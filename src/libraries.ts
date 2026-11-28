import type { Block } from "./block";
import { DEFAULT_REVIEW_AFTER_DAYS, isReviewAfterDays } from "./review";
import type { KeyValueStore } from "./storage";

/**
 * A named collection of blocks, such as one exam's material. Blocks live in one
 * shared pool; a library only lists which of them it holds, so a block in two
 * libraries is the same block, and editing it shows in both.
 */
export interface Library {
  id: string;
  name: string;
  /** Ids of the blocks in this library. */
  blockIds: string[];
  /** Days without opening before a block is due for review; absent until the user changes it. */
  reviewAfterDays?: number;
}

export interface LibraryState {
  libraries: Library[];
  /** The library open on the Library tab. */
  activeId: string;
}

/** The library made the first time the app runs with libraries, holding every block saved before them. */
export const FIRST_LIBRARY_ID = "my-library";
export const FIRST_LIBRARY_NAME = "My library";

const LIBRARIES_KEY = "cheat-sheet-builder/libraries";

/**
 * Turns the stored text (or null if nothing is stored) into libraries, checked
 * against the blocks that exist. Never throws, and never hides a block: ids of
 * blocks that no longer exist are dropped, and a block that is in no library
 * (as every block is, the first time) goes into the first library.
 */
export function parseLibraries(raw: string | null, blocks: Block[]): LibraryState {
  const libraries = readLibraries(raw);
  const blockIds = new Set(blocks.map((block) => block.id));
  for (const library of libraries) {
    library.blockIds = [...new Set(library.blockIds)].filter((id) => blockIds.has(id));
  }
  if (libraries.length === 0) {
    libraries.push({ id: FIRST_LIBRARY_ID, name: FIRST_LIBRARY_NAME, blockIds: [] });
  }
  const placed = new Set(libraries.flatMap((library) => library.blockIds));
  libraries[0].blockIds.push(...blocks.map((block) => block.id).filter((id) => !placed.has(id)));

  const storedActiveId = readActiveId(raw);
  const activeId = libraries.some((library) => library.id === storedActiveId)
    ? (storedActiveId as string)
    : libraries[0].id;
  return { libraries, activeId };
}

function parseJson(raw: string | null): unknown {
  if (raw === null) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function readLibraries(raw: string | null): Library[] {
  const parsed = parseJson(raw) as { libraries?: unknown } | null;
  if (typeof parsed !== "object" || parsed === null || !Array.isArray(parsed.libraries)) return [];
  const libraries: Library[] = [];
  const seenIds = new Set<string>();
  for (const item of parsed.libraries as unknown[]) {
    if (typeof item !== "object" || item === null) continue;
    const { id, name, blockIds, reviewAfterDays } = item as Record<string, unknown>;
    if (typeof id !== "string" || id === "" || seenIds.has(id)) continue;
    seenIds.add(id);
    libraries.push({
      id,
      name: typeof name === "string" && name.trim() !== "" ? name.trim() : "(unnamed)",
      blockIds: Array.isArray(blockIds)
        ? blockIds.filter((blockId): blockId is string => typeof blockId === "string")
        : [],
      ...(isReviewAfterDays(reviewAfterDays) && { reviewAfterDays }),
    });
  }
  return libraries;
}

function readActiveId(raw: string | null): string | null {
  const parsed = parseJson(raw) as { activeId?: unknown } | null;
  return typeof parsed === "object" && parsed !== null && typeof parsed.activeId === "string"
    ? parsed.activeId
    : null;
}

/**
 * Why `name` can't be used for a library, or null if it can. Names must be
 * non-empty and differ from every other library's, ignoring case.
 * `exceptId` is the library being renamed, which may keep its own name.
 */
export function libraryNameProblem(
  libraries: Library[],
  name: string,
  exceptId?: string,
): string | null {
  const trimmed = name.trim();
  if (trimmed === "") return "Give the library a name.";
  const taken = libraries.some(
    (library) => library.id !== exceptId && library.name.toLowerCase() === trimmed.toLowerCase(),
  );
  return taken ? `There's already a library called "${trimmed}".` : null;
}

/** A new, empty library. Check the name with `libraryNameProblem` first. */
export function createLibrary(name: string, id: string = crypto.randomUUID()): Library {
  return { id, name: name.trim(), blockIds: [] };
}

export function renameLibrary(libraries: Library[], id: string, name: string): Library[] {
  return libraries.map((library) =>
    library.id === id ? { ...library, name: name.trim() } : library,
  );
}

/** Days without opening before a block in the library is due for review. */
export function reviewAfterDaysOf(library: Library): number {
  return library.reviewAfterDays ?? DEFAULT_REVIEW_AFTER_DAYS;
}

/** Sets a library's review days. Check them with `isReviewAfterDays` first. */
export function setReviewAfterDays(libraries: Library[], id: string, days: number): Library[] {
  return libraries.map((library) =>
    library.id === id ? { ...library, reviewAfterDays: days } : library,
  );
}

/** Puts the block in the library, or takes it out. The libraries given are left unchanged. */
export function setMembership(
  libraries: Library[],
  libraryId: string,
  blockId: string,
  member: boolean,
): Library[] {
  return libraries.map((library) => {
    if (library.id !== libraryId) return library;
    const without = library.blockIds.filter((id) => id !== blockId);
    return { ...library, blockIds: member ? [...without, blockId] : without };
  });
}

/** Takes the block out of every library. */
export function removeEverywhere(libraries: Library[], blockId: string): Library[] {
  return libraries.map((library) => ({
    ...library,
    blockIds: library.blockIds.filter((id) => id !== blockId),
  }));
}

/** The libraries that hold the block. */
export function librariesWith(libraries: Library[], blockId: string): Library[] {
  return libraries.filter((library) => library.blockIds.includes(blockId));
}

/**
 * The blocks in any of the chosen libraries, each once even if it is in several,
 * in the pool's order.
 */
export function blocksInLibraries(
  blocks: Block[],
  libraries: Library[],
  libraryIds: string[],
): Block[] {
  const wanted = new Set(
    libraries
      .filter((library) => libraryIds.includes(library.id))
      .flatMap((library) => library.blockIds),
  );
  return blocks.filter((block) => wanted.has(block.id));
}

export function loadLibraries(blocks: Block[], store: KeyValueStore = localStorage): LibraryState {
  return parseLibraries(store.getItem(LIBRARIES_KEY), blocks);
}

/** Writes the libraries. Throws if the browser refuses, for example when storage is full. */
export function saveLibraries(state: LibraryState, store: KeyValueStore = localStorage): void {
  store.setItem(LIBRARIES_KEY, JSON.stringify(state));
}

/** What deleting a library would do to its blocks. */
export interface DeletionImpact {
  /** Blocks in no other library: deleted with it. */
  onlyHere: string[];
  /** Blocks also in another library: they stay there. */
  shared: string[];
  /** The other libraries that hold the shared blocks. */
  sharedWith: string[];
}

export function deletionImpact(libraries: Library[], libraryId: string): DeletionImpact {
  const library = libraries.find((candidate) => candidate.id === libraryId);
  const others = libraries.filter((candidate) => candidate.id !== libraryId);
  const elsewhere = new Set(others.flatMap((other) => other.blockIds));
  const blockIds = library?.blockIds ?? [];
  const shared = blockIds.filter((id) => elsewhere.has(id));
  return {
    onlyHere: blockIds.filter((id) => !elsewhere.has(id)),
    shared,
    sharedWith: others
      .filter((other) => other.blockIds.some((id) => shared.includes(id)))
      .map((other) => other.name),
  };
}

/**
 * Deletes the library and the blocks only it held; blocks also in another
 * library stay there. If it was the open library, the first one left opens; if
 * it was the last, a fresh, empty "My library" takes its place.
 */
export function deleteLibrary(
  blocks: Block[],
  state: LibraryState,
  libraryId: string,
  newId?: string,
): { blocks: Block[]; libraryState: LibraryState } {
  const gone = new Set(deletionImpact(state.libraries, libraryId).onlyHere);
  const left = state.libraries.filter((library) => library.id !== libraryId);
  const libraries = left.length > 0 ? left : [createLibrary(FIRST_LIBRARY_NAME, newId)];
  const activeId = libraries.some((library) => library.id === state.activeId)
    ? state.activeId
    : libraries[0].id;
  return {
    blocks: blocks.filter((block) => !gone.has(block.id)),
    libraryState: { libraries, activeId },
  };
}
