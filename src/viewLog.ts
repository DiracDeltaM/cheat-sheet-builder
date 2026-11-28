import type { KeyValueStore } from "./storage";

/** A field of a block, other than its text, that a view can change. */
export type ChangedField = "kind" | "tags" | "trippedUp";

const CHANGED_FIELDS: readonly ChangedField[] = ["kind", "tags", "trippedUp"];

/**
 * One time a block was open in the library's editor, recorded raw so the rules
 * that turn views into bursts can be decided (and changed) later.
 */
export interface ViewEntry {
  blockId: string;
  /** Milliseconds since the Unix epoch. */
  openedAt: number;
  closedAt: number;
  /** Time the block was open with the library showing and the browser tab in front. */
  visibleMs: number;
  /** Visible time, minus stretches with no mouse, key or scroll input longer than `IDLE_LIMIT_MS`. */
  activeMs: number;
  /** True if this was the sitting in which the block was written. */
  created: boolean;
  /** Length of the title and body together when the block was opened. */
  lengthBefore: number;
  /** Characters inserted, deleted or replaced in the title and body by the time it closed. */
  editDistance: number;
  changed: ChangedField[];
  /**
   * True for a sighting, not a view: the block's row was on screen in the review
   * list without the block being opened. Its open and close are when the row was
   * first on screen and when that was recorded.
   */
  seenInReview?: true;
}

/** How long a row must stay on screen in the review list to count as seen. */
export const SIGHTING_MS = 1000;

/** A sighting of the block's row in the review list, on screen from `firstOnScreenAt` until `now`. */
export function sightingEntry(blockId: string, firstOnScreenAt: number, now: number): ViewEntry {
  return {
    blockId,
    openedAt: firstOnScreenAt,
    closedAt: now,
    visibleMs: now - firstOnScreenAt,
    activeMs: 0,
    created: false,
    lengthBefore: 0,
    editDistance: 0,
    changed: [],
    seenInReview: true,
  };
}

/** How long without input before visible time stops counting as active. */
export const IDLE_LIMIT_MS = 2 * 60 * 1000;

/** A view shorter than this that changed nothing isn't recorded: nobody looked at the block. */
const NOTHING_HAPPENED_MS = 250;

/**
 * Levenshtein distance: the fewest single-character insertions, deletions and
 * replacements that turn `a` into `b`. Two rows of the usual table are enough.
 */
export function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      const replace = previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1);
      current.push(Math.min(replace, previous[j] + 1, current[j - 1] + 1));
    }
    previous = current;
  }
  return previous[b.length];
}

/**
 * Measures one view's visible and active time from the events the page reports.
 * Every method takes the current time, so tests can drive it without waiting.
 */
export class ViewClock {
  private visibleMs = 0;
  private activeMs = 0;
  private lastEventAt: number;
  private lastInputAt: number;
  private visible: boolean;

  constructor(now: number, visible: boolean) {
    this.visible = visible;
    this.lastEventAt = now;
    this.lastInputAt = now; // opening a block is itself input
  }

  /** Adds the time since the last event, if the block was visible during it. */
  private advance(now: number): void {
    if (this.visible) {
      this.visibleMs += now - this.lastEventAt;
      const activeUntil = Math.min(now, this.lastInputAt + IDLE_LIMIT_MS);
      this.activeMs += Math.max(0, activeUntil - this.lastEventAt);
    }
    this.lastEventAt = now;
  }

  /** The user moved the mouse, typed or scrolled. */
  input(now: number): void {
    this.advance(now);
    this.lastInputAt = now;
  }

  setVisible(visible: boolean, now: number): void {
    if (visible === this.visible) return;
    this.advance(now);
    this.visible = visible;
    if (visible) this.lastInputAt = now; // coming back to the block counts as input
  }

  finish(now: number): { visibleMs: number; activeMs: number } {
    this.advance(now);
    return { visibleMs: this.visibleMs, activeMs: this.activeMs };
  }
}

/** True if the entry is worth keeping: someone looked at the block, or changed it. */
export function isRealView(entry: ViewEntry): boolean {
  return (
    entry.visibleMs >= NOTHING_HAPPENED_MS || entry.editDistance > 0 || entry.changed.length > 0
  );
}

function isFiniteNumber(x: unknown): x is number {
  return typeof x === "number" && Number.isFinite(x);
}

function toViewEntry(raw: unknown): ViewEntry | null {
  if (typeof raw !== "object" || raw === null) return null;
  const obj = raw as Record<string, unknown>;
  const numbers = [
    obj.openedAt,
    obj.closedAt,
    obj.visibleMs,
    obj.activeMs,
    obj.lengthBefore,
    obj.editDistance,
  ];
  if (typeof obj.blockId !== "string" || !numbers.every(isFiniteNumber)) return null;
  return {
    blockId: obj.blockId,
    openedAt: obj.openedAt as number,
    closedAt: obj.closedAt as number,
    visibleMs: obj.visibleMs as number,
    activeMs: obj.activeMs as number,
    created: obj.created === true,
    lengthBefore: obj.lengthBefore as number,
    editDistance: obj.editDistance as number,
    changed: Array.isArray(obj.changed)
      ? CHANGED_FIELDS.filter((field) => (obj.changed as unknown[]).includes(field))
      : [],
    ...(obj.seenInReview === true && { seenInReview: true }),
  };
}

/**
 * Turns the stored text (or null if nothing is stored) into entries. Never throws:
 * an unreadable entry is dropped, since one lost view barely changes a block's value.
 */
export function parseViewLog(raw: string | null): ViewEntry[] {
  if (raw === null) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  return parsed.map(toViewEntry).filter((entry): entry is ViewEntry => entry !== null);
}

const VIEW_LOG_KEY = "cheat-sheet-builder/views";

export function loadViewLog(store: KeyValueStore = localStorage): ViewEntry[] {
  return parseViewLog(store.getItem(VIEW_LOG_KEY));
}

/** Adds one entry to the saved log. Throws if the browser refuses, for example when storage is full. */
export function appendView(entry: ViewEntry, store: KeyValueStore = localStorage): void {
  store.setItem(VIEW_LOG_KEY, JSON.stringify([...loadViewLog(store), entry]));
}
