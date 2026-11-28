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

/** A block's value at a build, and the parts it came from. */
export interface BlockValueAtBuild {
  blockId: string;
  value: number;
  need: NeedLevel;
  /** True if no view counted, so its spike was the "unknown" placeholder. */
  unknown: boolean;
  /** Present if no view counted but the block was seen in the review list, so it was read as known. */
  skipped?: true;
  spike: number;
}

/** A block a build left off the sheet, why, and the value it had then. */
export interface CutEntry extends BlockValueAtBuild {
  reason: CutReason;
}

/** A block off the sheet: cut by the build, or taken off by hand. */
export type OffSheetEntry = CutEntry | (BlockValueAtBuild & { reason: "taken off" });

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
  /**
   * Cut blocks put on the sheet by hand since the build. `blockIds` and `cut`
   * stay as the build chose, so taking one off again restores its original reason.
   */
  putOn: string[];
  /** Chosen blocks taken off by hand since the build, with their values then, for the cut list. */
  takenOff: BlockValueAtBuild[];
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

function readValueAtBuild(raw: unknown): BlockValueAtBuild | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { blockId, value, need, unknown, skipped, spike } = raw as Record<string, unknown>;
  if (typeof blockId !== "string") return null;
  return {
    blockId,
    value: typeof value === "number" ? value : 0,
    need: need === "low" || need === "high" ? need : "normal",
    unknown: unknown === true,
    ...(skipped === true && { skipped: true }),
    spike: typeof spike === "number" ? spike : 0,
  };
}

function readCut(raw: unknown): CutEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((item): CutEntry[] => {
    const entry = readValueAtBuild(item);
    const { reason } = item as Record<string, unknown>;
    if (entry === null || !CUT_REASONS.includes(reason as CutReason)) return [];
    return [{ ...entry, reason: reason as CutReason }];
  });
}

type HandChanges = Pick<SheetBuild, "putOn" | "takenOff">;

/**
 * The changes by hand that still make sense for this build: cut blocks put on,
 * and chosen blocks taken off, each once. Builds saved with swaps (2026-11-27,
 * before Take off and Put on) have each swap read as one of each.
 */
function readHandChanges(raw: Record<string, unknown>, blockIds: string[], cut: CutEntry[]) {
  const chosen = new Set(blockIds);
  const cutIds = new Set(cut.map((entry) => entry.blockId));
  const swaps = Array.isArray(raw.swaps) ? raw.swaps : [];
  const swapField = (field: string) =>
    swaps.map((swap) => (typeof swap === "object" && swap !== null ? swap[field] : null));
  const putOnRaw = [...(Array.isArray(raw.putOn) ? raw.putOn : []), ...swapField("swapIn")];
  const takenOffRaw = [
    ...(Array.isArray(raw.takenOff) ? raw.takenOff : []),
    ...swapField("swapOut"),
  ];
  const changes: HandChanges = { putOn: [], takenOff: [] };
  for (const id of readIds(putOnRaw)) {
    if (cutIds.has(id) && !changes.putOn.includes(id)) changes.putOn.push(id);
  }
  for (const entry of takenOffRaw.map(readValueAtBuild)) {
    if (entry === null || !chosen.has(entry.blockId)) continue;
    if (changes.takenOff.some((taken) => taken.blockId === entry.blockId)) continue;
    changes.takenOff.push(entry);
  }
  return changes;
}

const readIds = (raw: unknown[]) => raw.filter((id): id is string => typeof id === "string");

function readBuild(raw: unknown): SheetBuild | null {
  if (typeof raw !== "object" || raw === null) return null;
  const fields = raw as Record<string, unknown>;
  const { builtAt, candidateIds, blockIds, cut, needs, fontSize, flaggedIds } = fields;
  if (typeof builtAt !== "number" || !Number.isFinite(builtAt) || !Array.isArray(blockIds)) {
    return null;
  }
  const chosenIds = readIds(blockIds);
  const cutEntries = readCut(cut);
  return {
    builtAt,
    // Builds from before the selection put every candidate on the sheet.
    candidateIds: readIds(Array.isArray(candidateIds) ? candidateIds : blockIds),
    blockIds: chosenIds,
    cut: cutEntries,
    needs: readNeeds(needs),
    fontSize: readFontSize(fontSize),
    flaggedIds: Array.isArray(flaggedIds) ? readIds(flaggedIds) : null,
    ...readHandChanges(fields, chosenIds, cutEntries),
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
      putOn: [],
      takenOff: [],
    },
  };
}

/** The ids on the sheet: the build's choice, with the changes made by hand since. */
export function onSheetIds(build: SheetBuild): string[] {
  const takenOff = new Set(build.takenOff.map((entry) => entry.blockId));
  return [...build.blockIds.filter((id) => !takenOff.has(id)), ...build.putOn];
}

/** What is off the sheet and why: the build's cut list without blocks put on, then blocks taken off. */
export function offSheet(build: SheetBuild): OffSheetEntry[] {
  return [
    ...build.cut.filter((entry) => !build.putOn.includes(entry.blockId)),
    ...build.takenOff.map((entry): OffSheetEntry => ({ ...entry, reason: "taken off" })),
  ];
}

/** How many blocks were put on or taken off by hand since the build; rebuilding undoes them. */
export function handChangeCount(build: SheetBuild): number {
  return build.putOn.length + build.takenOff.length;
}

/** The sheet with its build's changes by hand replaced. */
function withHandChanges(sheet: Sheet & { build: SheetBuild }, changes: HandChanges): Sheet {
  return { ...sheet, build: { ...sheet.build, ...changes } };
}

/**
 * Takes a block off the sheet until the next build. A block put on by hand just
 * goes back to the cut list with its original reason; one the build chose is
 * listed as taken off, with `value` (its value at the build). Anything else
 * leaves the sheet as it is.
 */
export function takeOffSheet(sheet: Sheet, value: BlockValueAtBuild): Sheet {
  const build = sheet.build;
  if (build === null || !onSheetIds(build).includes(value.blockId)) return sheet;
  return build.putOn.includes(value.blockId)
    ? withHandChanges(
        { ...sheet, build },
        {
          putOn: build.putOn.filter((id) => id !== value.blockId),
          takenOff: build.takenOff,
        },
      )
    : withHandChanges(
        { ...sheet, build },
        {
          putOn: build.putOn,
          takenOff: [...build.takenOff, value],
        },
      );
}

/**
 * Puts a block that is off the sheet on it until the next build: a block taken
 * off by hand goes back, and a cut one is listed as put on. Doesn't check that it
 * fits; the cut list offers it only when it does. Anything else leaves the sheet as it is.
 */
export function putOnSheet(sheet: Sheet, blockId: string): Sheet {
  const build = sheet.build;
  if (build === null || !offSheet(build).some((entry) => entry.blockId === blockId)) return sheet;
  return build.takenOff.some((entry) => entry.blockId === blockId)
    ? withHandChanges(
        { ...sheet, build },
        {
          putOn: build.putOn,
          takenOff: build.takenOff.filter((entry) => entry.blockId !== blockId),
        },
      )
    : withHandChanges(
        { ...sheet, build },
        {
          putOn: [...build.putOn, blockId],
          takenOff: build.takenOff,
        },
      );
}

/**
 * Swaps a block that is off the sheet for one that is on it: takes `swapOut`
 * off and puts `swapIn` on. If either isn't where it should be, nothing changes.
 */
export function swapBlocks(sheet: Sheet, swapIn: string, swapOut: BlockValueAtBuild): Sheet {
  const build = sheet.build;
  if (build === null) return sheet;
  const isOff = offSheet(build).some((entry) => entry.blockId === swapIn);
  if (!isOff || !onSheetIds(build).includes(swapOut.blockId)) return sheet;
  return putOnSheet(takeOffSheet(sheet, swapOut), swapIn);
}

/** The built blocks that still exist, in the pool's order (so groups keep oldest first). */
export function builtBlocks(build: SheetBuild, blocks: Block[]): Block[] {
  const onSheet = new Set(onSheetIds(build));
  return blocks.filter((block) => onSheet.has(block.id));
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
