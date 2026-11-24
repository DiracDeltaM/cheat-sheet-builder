import type { Block } from "./block";
import { MAX_FONT_PT, MIN_FONT_PT } from "./layout";
import type { CutReason } from "./select";
import { readSheetSettings, type SheetSettings } from "./sheetSettings";
import type { KeyValueStore } from "./storage";

/** How much a block is needed for one exam. Set per sheet, and normal unless the user says otherwise. */
export type NeedLevel = "low" | "normal" | "high";

export const NEED_LEVELS: readonly NeedLevel[] = ["low", "normal", "high"];

/** Need by block id. Blocks at normal aren't listed, so only the exceptions are stored. */
export type Needs = Record<string, NeedLevel>;

/** A block a build left off the sheet, why, and the value it had then. */
export interface CutEntry {
  blockId: string;
  reason: CutReason;
  value: number;
  need: NeedLevel;
  /** True if no view counted, so its spike was the "unknown" placeholder. */
  unknown: boolean;
  spike: number;
}

/**
 * What one press of Build decided. The sheet shows these blocks, with their
 * current text, until the user builds again; nothing else changes the choice.
 */
export interface SheetBuild {
  /** Milliseconds since the Unix epoch. Views up to this moment are the ones this build used. */
  builtAt: number;
  /** The blocks the build chose from: every block in the sheet's libraries then. */
  candidateIds: string[];
  /** The blocks on the sheet. */
  blockIds: string[];
  cut: CutEntry[];
  /** The need levels the build used, to tell when they have changed since. */
  needs: Needs;
  /** The font size the build selected for, or null for Auto. */
  fontSize: number | null;
  /**
   * The candidates marked "trips me up" at the build, to tell when marks have
   * changed since; null for builds from before this was saved.
   */
  flaggedIds: string[] | null;
}

/** A sheet for one exam, with its own headings, libraries and build. */
export interface Sheet extends SheetSettings {
  id: string;
  name: string;
  /** The exam's date as `YYYY-MM-DD`, the form a date input gives. */
  examDate: string;
  needs: Needs;
  /** The font size the user set, or null to let the sheet size itself (Auto). */
  fontSize: number | null;
  /** null until Build is first pressed. */
  build: SheetBuild | null;
}

export interface SheetState {
  sheets: Sheet[];
  /** The sheet open on the Sheet tab, or null when there are none. */
  activeId: string | null;
}

const SHEETS_KEY = "cheat-sheet-builder/sheets";

/** True if `date` is a real calendar date written as `YYYY-MM-DD`. */
export function isExamDate(date: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (match === null) return false;
  const [year, month, day] = match.slice(1).map(Number);
  const parsed = new Date(year, month - 1, day);
  return (
    parsed.getFullYear() === year && parsed.getMonth() === month - 1 && parsed.getDate() === day
  );
}

/** The date as people read it, e.g. "Sat, Dec 5, 2026", in the browser's language. */
export function formatExamDate(date: string): string {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

/**
 * Turns the stored text (or null if nothing is stored) into sheets. Never throws:
 * a sheet without an id, a name or a real date is dropped, and a build that can't
 * be read is treated as not built, so the user only has to press Build again.
 */
export function parseSheets(raw: string | null): SheetState {
  let parsed: unknown = null;
  try {
    parsed = raw === null ? null : JSON.parse(raw);
  } catch {
    // Unreadable text reads as no sheets.
  }
  if (typeof parsed !== "object" || parsed === null) return { sheets: [], activeId: null };
  const { sheets: storedSheets, activeId: storedActiveId } = parsed as Record<string, unknown>;
  const sheets: Sheet[] = [];
  for (const item of Array.isArray(storedSheets) ? storedSheets : []) {
    if (typeof item !== "object" || item === null) continue;
    const { id, name, examDate, needs, fontSize, build } = item as Record<string, unknown>;
    if (typeof id !== "string" || id === "" || sheets.some((sheet) => sheet.id === id)) continue;
    if (typeof name !== "string" || name.trim() === "") continue;
    if (typeof examDate !== "string" || !isExamDate(examDate)) continue;
    sheets.push({
      needs: readNeeds(needs),
      fontSize: readFontSize(fontSize),
      id,
      name: name.trim(),
      examDate,
      build: readBuild(build),
      ...readSheetSettings(item),
    });
  }
  const activeId = sheets.some((sheet) => sheet.id === storedActiveId)
    ? (storedActiveId as string)
    : (sheets[0]?.id ?? null);
  return { sheets, activeId };
}

/** The low and high levels in a stored value; anything else reads as normal. */
function readNeeds(raw: unknown): Needs {
  const needs: Needs = {};
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return needs;
  for (const [blockId, level] of Object.entries(raw)) {
    if (level === "low" || level === "high") needs[blockId] = level;
  }
  return needs;
}

/** A font size within the sheet's range, or null (Auto) for anything else. */
function readFontSize(raw: unknown): number | null {
  return typeof raw === "number" && raw >= MIN_FONT_PT && raw <= MAX_FONT_PT ? raw : null;
}

const CUT_REASONS: readonly CutReason[] = ["too tall", "flagged overflow", "lower value"];

function readCut(raw: unknown): CutEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item): CutEntry[] => {
    if (typeof item !== "object" || item === null) return [];
    const { blockId, reason, value, need, unknown, spike } = item as Record<string, unknown>;
    if (typeof blockId !== "string" || !CUT_REASONS.includes(reason as CutReason)) return [];
    return [
      {
        blockId,
        reason: reason as CutReason,
        value: typeof value === "number" ? value : 0,
        need: need === "low" || need === "high" ? need : "normal",
        unknown: unknown === true,
        spike: typeof spike === "number" ? spike : 0,
      },
    ];
  });
}

const readIds = (raw: unknown[]) => raw.filter((id): id is string => typeof id === "string");

function readBuild(raw: unknown): SheetBuild | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { builtAt, candidateIds, blockIds, cut, needs, fontSize, flaggedIds } = raw as Record<
    string,
    unknown
  >;
  if (typeof builtAt !== "number" || !Number.isFinite(builtAt) || !Array.isArray(blockIds)) {
    return null;
  }
  return {
    builtAt,
    // Builds from before the selection put every candidate on the sheet.
    candidateIds: readIds(Array.isArray(candidateIds) ? candidateIds : blockIds),
    blockIds: readIds(blockIds),
    cut: readCut(cut),
    needs: readNeeds(needs),
    fontSize: readFontSize(fontSize),
    flaggedIds: Array.isArray(flaggedIds) ? readIds(flaggedIds) : null,
  };
}

/**
 * Why a sheet can't have this name and date, or null if it can. Names must be
 * non-empty and differ from every other sheet's, ignoring case; the date must be
 * a real one. `exceptId` is the sheet being edited, which may keep its own name.
 */
export function sheetProblem(
  sheets: Sheet[],
  name: string,
  examDate: string,
  exceptId?: string,
): string | null {
  const trimmed = name.trim();
  if (trimmed === "") return "Give the sheet a name, such as the exam it's for.";
  const taken = sheets.some(
    (sheet) => sheet.id !== exceptId && sheet.name.toLowerCase() === trimmed.toLowerCase(),
  );
  if (taken) return `There's already a sheet called "${trimmed}".`;
  if (!isExamDate(examDate)) return "Choose the date of the exam.";
  return null;
}

/**
 * A new sheet, not yet built, starting from `startFrom`'s headings and libraries.
 * Check the name and date with `sheetProblem` first.
 */
export function createSheet(
  name: string,
  examDate: string,
  startFrom: SheetSettings,
  id: string = crypto.randomUUID(),
): Sheet {
  return {
    ...startFrom,
    id,
    name: name.trim(),
    examDate,
    needs: {},
    fontSize: null,
    build: null,
  };
}

/** The state with one sheet replaced by `change(sheet)`. */
export function updateSheet(
  state: SheetState,
  id: string,
  change: (sheet: Sheet) => Sheet,
): SheetState {
  return {
    ...state,
    sheets: state.sheets.map((sheet) => (sheet.id === id ? change(sheet) : sheet)),
  };
}

export function needOf(needs: Needs, blockId: string): NeedLevel {
  return needs[blockId] ?? "normal";
}

/** The sheet with one block's need set; normal removes it from the stored exceptions. */
export function withNeed(sheet: Sheet, blockId: string, level: NeedLevel): Sheet {
  const needs = { ...sheet.needs };
  if (level === "normal") {
    delete needs[blockId];
  } else {
    needs[blockId] = level;
  }
  return { ...sheet, needs };
}

/** The sheet with its font size set, or null to go back to Auto. */
export function withFontSize(sheet: Sheet, fontSize: number | null): Sheet {
  return { ...sheet, fontSize };
}

/** The state without the sheet; if it was open, the first remaining sheet opens. */
export function deleteSheet(state: SheetState, id: string): SheetState {
  const sheets = state.sheets.filter((sheet) => sheet.id !== id);
  const activeId = state.activeId === id ? (sheets[0]?.id ?? null) : state.activeId;
  return { sheets, activeId };
}

/** What the selection decided, for `buildSheet` to save. */
export interface ChosenBlocks {
  blockIds: string[];
  cut: CutEntry[];
}

/**
 * The sheet built now: `candidates` are the blocks in its libraries, `chosen`
 * what the selection put on the sheet and cut.
 */
export function buildSheet(
  sheet: Sheet,
  candidates: Block[],
  chosen: ChosenBlocks,
  now: number = Date.now(),
): Sheet {
  return {
    ...sheet,
    build: {
      builtAt: now,
      candidateIds: candidates.map((block) => block.id),
      blockIds: chosen.blockIds,
      cut: chosen.cut,
      needs: { ...sheet.needs },
      fontSize: sheet.fontSize,
      flaggedIds: flaggedIdsOf(candidates),
    },
  };
}

/** The built blocks that still exist, in the pool's order (so groups keep oldest first). */
export function builtBlocks(build: SheetBuild, blocks: Block[]): Block[] {
  const chosen = new Set(build.blockIds);
  return blocks.filter((block) => chosen.has(block.id));
}

const flaggedIdsOf = (blocks: Block[]) =>
  blocks.filter((block) => block.trippedUp).map((block) => block.id);

/** Something a build used that is different now. */
export type SheetChange = "blocks" | "need" | "flags" | "font size";

/**
 * What has changed since the sheet was built: "blocks" if its libraries now hold
 * different blocks (added, removed or deleted, or libraries ticked differently),
 * "need" if any need level differs, "flags" if a candidate was marked or unmarked
 * "trips me up", "font size" if the size differs. Edited text doesn't count,
 * since the sheet already shows the current text.
 */
export function changesSinceBuild(
  build: SheetBuild,
  candidates: Block[],
  sheet: Pick<Sheet, "needs" | "fontSize">,
): SheetChange[] {
  const { needs } = sheet;
  const changes: SheetChange[] = [];
  const built = new Set(build.candidateIds);
  if (candidates.length !== built.size || candidates.some((block) => !built.has(block.id))) {
    changes.push("blocks");
  }
  const blockIds = new Set([...Object.keys(build.needs), ...Object.keys(needs)]);
  if ([...blockIds].some((id) => needOf(build.needs, id) !== needOf(needs, id))) {
    changes.push("need");
  }
  if (build.flaggedIds !== null) {
    const flaggedThen = new Set(build.flaggedIds);
    const flaggedNow = flaggedIdsOf(candidates);
    if (flaggedNow.length !== flaggedThen.size || flaggedNow.some((id) => !flaggedThen.has(id))) {
      changes.push("flags");
    }
  }
  if (build.fontSize !== sheet.fontSize) changes.push("font size");
  return changes;
}

export function loadSheets(store: KeyValueStore = localStorage): SheetState {
  return parseSheets(store.getItem(SHEETS_KEY));
}

/** Writes the sheets. Throws if the browser refuses, for example when storage is full. */
export function saveSheets(state: SheetState, store: KeyValueStore = localStorage): void {
  store.setItem(SHEETS_KEY, JSON.stringify(state));
}
