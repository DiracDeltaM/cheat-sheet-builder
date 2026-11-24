import type { KeyValueStore } from "./storage";

/**
 * A heading the user chose for a block on the sheet, replacing the automatic one:
 * the heading's text, or null to leave the block out of every heading.
 */
export type HeadingOverride = string | null;

/**
 * What the user decided for a sheet, kept apart from the library because blocks
 * store only facts about themselves. Each saved sheet (`src/sheets.ts`) has its own;
 * the single record saved before sheets existed seeds the first one made.
 */
export interface SheetSettings {
  /** By block id. A block that isn't listed gets its automatic heading. */
  headingOverrides: Record<string, HeadingOverride>;
  /** The libraries this sheet draws its blocks from, or null until chosen, meaning all of them. */
  libraryIds: string[] | null;
}

export const EMPTY_SHEET_SETTINGS: SheetSettings = { headingOverrides: {}, libraryIds: null };

/** Where the one sheet was saved before there were saved sheets per exam. */
const SHEET_KEY = "cheat-sheet-builder/sheet";

/**
 * Turns the stored text (or null if nothing is stored) into settings. Never throws:
 * anything unreadable is dropped, since a lost override only puts a block back
 * under its automatic heading.
 */
export function parseSheetSettings(raw: string | null): SheetSettings {
  if (raw === null) return EMPTY_SHEET_SETTINGS;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return EMPTY_SHEET_SETTINGS;
  }
  return readSheetSettings(parsed);
}

/** The settings held in an already-parsed value, dropping anything unreadable. */
export function readSheetSettings(parsed: unknown): SheetSettings {
  if (typeof parsed !== "object" || parsed === null) return EMPTY_SHEET_SETTINGS;
  const { headingOverrides: storedOverrides, libraryIds: storedLibraryIds } = parsed as {
    headingOverrides?: unknown;
    libraryIds?: unknown;
  };
  const headingOverrides: Record<string, HeadingOverride> = {};
  if (
    typeof storedOverrides === "object" &&
    storedOverrides !== null &&
    !Array.isArray(storedOverrides)
  ) {
    for (const [blockId, override] of Object.entries(storedOverrides)) {
      if (override === null) {
        headingOverrides[blockId] = null;
      } else if (typeof override === "string" && override.trim() !== "") {
        headingOverrides[blockId] = override.trim();
      }
    }
  }
  const libraryIds = Array.isArray(storedLibraryIds)
    ? storedLibraryIds.filter((id): id is string => typeof id === "string")
    : null;
  return { headingOverrides, libraryIds };
}

/** The settings with the sheet drawing from these libraries. */
export function withLibraryIds<T extends SheetSettings>(settings: T, libraryIds: string[]): T {
  return { ...settings, libraryIds };
}

/**
 * The settings with one block's heading changed. `undefined` removes the
 * override, so the block goes back to its automatic heading.
 */
export function withHeadingOverride<T extends SheetSettings>(
  settings: T,
  blockId: string,
  override: HeadingOverride | undefined,
): T {
  const headingOverrides = { ...settings.headingOverrides };
  if (override === undefined) {
    delete headingOverrides[blockId];
  } else {
    headingOverrides[blockId] = override;
  }
  return { ...settings, headingOverrides };
}

export function loadSheetSettings(store: KeyValueStore = localStorage): SheetSettings {
  return parseSheetSettings(store.getItem(SHEET_KEY));
}
