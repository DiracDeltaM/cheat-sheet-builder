import type { Block, BlockKind } from "./block";
import type { NeedLevel } from "./sheets";
import type { ViewEntry } from "./viewLog";

/**
 * Every number in the value model, in one place. Placeholders chosen on
 * 2026-11-23 before any real view history existed (see PLAN.md); they are meant
 * to be replaced once spring's logs show what bursts actually look like.
 */
export const VALUE_MODEL = {
  /** Only the ratios matter. */
  need: { low: 0.5, normal: 1, high: 2 } satisfies Record<NeedLevel, number>,
  /** Added to every block's score. */
  base: 0.5,
  /** Small, so that any real burst outweighs kind. */
  kind: {
    problem: 0.4,
    technique: 0.3,
    other: 0.2,
    theorem: 0.1,
    definition: 0,
  } satisfies Record<BlockKind, number>,
  /** The spike given to a block with no counted views: no evidence either way. */
  unknownSpike: 0.5,
  /** A view with less active time than this, and no meaningful edit, is a misclick or scroll-past. */
  tooShortMs: 2 * 1000,
  /** A day's active time up to this is a normal refresh; only time beyond it counts. */
  normalMs: 90 * 1000,
  /** Burst size per counted open beyond the first that day. */
  perExtraOpen: 1,
  /** Burst size per minute of active time beyond normal that day. */
  perExtraMinute: 0.5,
  /** Burst size per meaningful edit. */
  perMeaningfulEdit: 1,
  /** An edit is meaningful, not a typo fix, if it changes more than this many characters… */
  meaningfulEditChars: 3,
  /** …and more than this share of the block's text. */
  meaningfulEditShare: 0.05,
  /** fade(days) = (1 + days)^(−fadeExponent). */
  fadeExponent: 0.4,
};

const DAY_MS = 24 * 60 * 60 * 1000;

/** True if the view changed the block's text by more than a typo fix. */
export function isMeaningfulEdit(view: ViewEntry): boolean {
  return (
    view.editDistance > VALUE_MODEL.meaningfulEditChars &&
    view.editDistance > VALUE_MODEL.meaningfulEditShare * Math.max(view.lengthBefore, 1)
  );
}

/** Local midnight of the day containing `time`. */
function startOfDay(time: number): number {
  const date = new Date(time);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

/** Local midnight at the start of a `YYYY-MM-DD` date. */
function startOfDate(date: string): number {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(year, month - 1, day).getTime();
}

/** Calendar days from the day of `time` to the exam's date: 0 on the exam day, 1 the day before. */
export function daysBeforeExam(time: number, examDate: string): number {
  // Rounded, since a day with a daylight-saving change is 23 or 25 hours long.
  return Math.round((startOfDate(examDate) - startOfDay(time)) / DAY_MS);
}

export function fade(days: number): number {
  return (1 + days) ** -VALUE_MODEL.fadeExponent;
}

/** One calendar day's views of a block, as a burst. */
export interface Burst {
  daysBeforeExam: number;
  /** Counted views that day. */
  opens: number;
  activeMs: number;
  meaningfulEdits: number;
  /** a·(opens beyond the first) + b·(minutes beyond normal) + edits; 0 for a single normal refresh. */
  size: number;
}

/**
 * The block's bursts, one per calendar day with counted views. A view counts if
 * it isn't the sitting in which the block was written, ended by `until` (the
 * build), falls on or before the exam day, and is either long enough or made a
 * meaningful edit.
 */
export function burstsOf(
  blockId: string,
  views: ViewEntry[],
  examDate: string,
  until: number,
): Burst[] {
  const byDay = new Map<number, ViewEntry[]>();
  for (const view of views) {
    if (view.blockId !== blockId || view.created || view.seenInReview || view.closedAt > until) {
      continue;
    }
    const days = daysBeforeExam(view.openedAt, examDate);
    if (days < 0) continue;
    if (view.activeMs < VALUE_MODEL.tooShortMs && !isMeaningfulEdit(view)) continue;
    byDay.set(days, [...(byDay.get(days) ?? []), view]);
  }
  return [...byDay.entries()]
    .sort(([a], [b]) => b - a)
    .map(([days, dayViews]) => {
      const opens = dayViews.length;
      const activeMs = dayViews.reduce((sum, view) => sum + view.activeMs, 0);
      const meaningfulEdits = dayViews.filter(isMeaningfulEdit).length;
      const extraMinutes = Math.max(0, activeMs - VALUE_MODEL.normalMs) / 60000;
      return {
        daysBeforeExam: days,
        opens,
        activeMs,
        meaningfulEdits,
        size:
          VALUE_MODEL.perExtraOpen * (opens - 1) +
          VALUE_MODEL.perExtraMinute * extraMinutes +
          VALUE_MODEL.perMeaningfulEdit * meaningfulEdits,
      };
    });
}

/** A block's value for one sheet, with the parts it was made from, so a cut can be explained. */
export interface BlockValue {
  blockId: string;
  need: number;
  /**
   * Σ burst size × fade; 0 for a block seen in review and not opened;
   * `VALUE_MODEL.unknownSpike` for a block neither viewed nor seen.
   */
  spike: number;
  /** True if no view counted and the block wasn't seen in review, so the spike is the placeholder. */
  unknown: boolean;
  /** True if no view counted but the block was seen in the review list: seen and skipped, read as known. */
  skipped: boolean;
  /** s = base + kind + spike. */
  score: number;
  /** 1 − e^(−s): how likely the block is to be forgotten without the sheet. */
  forget: number;
  /** need × forget. */
  value: number;
}

/**
 * value = need × (1 − e^(−s)), with s = base + kind + spike. A block with no
 * counted views is read as known (spike 0) if it was seen in the review list by
 * `until`, and as unknown otherwise.
 */
export function valueOf(
  block: Block,
  need: NeedLevel,
  views: ViewEntry[],
  examDate: string,
  until: number,
): BlockValue {
  const bursts = burstsOf(block.id, views, examDate, until);
  const seen = views.some(
    (view) => view.blockId === block.id && view.seenInReview && view.closedAt <= until,
  );
  const skipped = bursts.length === 0 && seen;
  const unknown = bursts.length === 0 && !seen;
  const spike = unknown
    ? VALUE_MODEL.unknownSpike
    : bursts.reduce((sum, burst) => sum + burst.size * fade(burst.daysBeforeExam), 0);
  const score = VALUE_MODEL.base + VALUE_MODEL.kind[block.kind] + spike;
  const forget = 1 - Math.exp(-score);
  const needWeight = VALUE_MODEL.need[need];
  return {
    blockId: block.id,
    need: needWeight,
    spike,
    unknown,
    skipped,
    score,
    forget,
    value: needWeight * forget,
  };
}
