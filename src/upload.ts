import { BLOCK_KINDS, type Block } from "./block";
import { createLibrary, libraryNameProblem, type Library, type LibraryState } from "./libraries";
import { toBlock } from "./storage";

/** Bigger than any real library: a file this size is almost certainly the wrong file. */
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

/** A file of blocks that has been read but not yet added to the app. */
export interface BlockFile {
  fileName: string;
  /** The entries that are valid blocks, in the file's order. */
  blocks: Block[];
  /** Entries that aren't valid blocks, left out. */
  unreadable: number;
}

export type ReadResult = { ok: true; file: BlockFile } | { ok: false; message: string };

/**
 * An uploaded entry is a block if it has a non-empty title, a text body and one
 * of the five kinds. Stricter than reading the app's own storage, which fills in
 * defaults, so a file of unrelated objects isn't taken for untitled blocks.
 */
function toUploadedBlock(entry: unknown): Block | null {
  if (typeof entry !== "object" || entry === null) return null;
  const { title, body, kind } = entry as Record<string, unknown>;
  if (typeof title !== "string" || title.trim() === "") return null;
  if (typeof body !== "string") return null;
  if (!(BLOCK_KINDS as readonly unknown[]).includes(kind)) return null;
  return toBlock(entry);
}

/** Reads a file in the app's block format: a JSON list of blocks. */
export function readBlockFile(fileName: string, text: string): ReadResult {
  const notBlocks = {
    ok: false as const,
    message: `${fileName} couldn't be read: it isn't a JSON list of blocks. Nothing was added.`,
  };
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return notBlocks;
  }
  if (!Array.isArray(parsed)) return notBlocks;
  const blocks = parsed.map(toUploadedBlock).filter((block): block is Block => block !== null);
  if (blocks.length === 0) {
    return {
      ok: false,
      message:
        parsed.length === 0
          ? `${fileName} has no blocks in it. Nothing was added.`
          : `None of the ${parsed.length} entries in ${fileName} is a block with a title, a body and a kind. Nothing was added.`,
    };
  }
  return { ok: true, file: { fileName, blocks, unreadable: parsed.length - blocks.length } };
}

/** What uploading the file's blocks would change. */
export interface UploadMerge {
  /** Blocks to add to the app. */
  newBlocks: Block[];
  /** The ids to list in the chosen library, in the file's order: new blocks and ones already here. */
  libraryIds: string[];
  /** Entries with the same content as a block already here (or earlier in the file), skipped. */
  alreadyHere: number;
  /** New blocks whose id belonged to a different block, so they were given a new one. */
  newIds: number;
}

const contentKey = (block: Block) =>
  JSON.stringify([block.title, block.body, block.kind, block.tags]);

/**
 * Applies the duplicate rule: an entry with the same title, body, kind and tags
 * as a block already here is skipped, whatever its id; one whose id is taken
 * but whose content differs is added under a new id, so nothing is overwritten.
 */
export function mergeUpload(
  pool: Block[],
  uploaded: Block[],
  newId: () => string = () => crypto.randomUUID(),
): UploadMerge {
  const idByContent = new Map(pool.map((block) => [contentKey(block), block.id]));
  const takenIds = new Set(pool.map((block) => block.id));
  const newBlocks: Block[] = [];
  const libraryIds: string[] = [];
  let alreadyHere = 0;
  let newIds = 0;
  for (const entry of uploaded) {
    const key = contentKey(entry);
    const existingId = idByContent.get(key);
    if (existingId !== undefined) {
      alreadyHere++;
      if (!libraryIds.includes(existingId)) libraryIds.push(existingId);
      continue;
    }
    let block = entry;
    if (takenIds.has(block.id)) {
      block = { ...block, id: newId() };
      newIds++;
    }
    takenIds.add(block.id);
    idByContent.set(key, block.id);
    newBlocks.push(block);
    libraryIds.push(block.id);
  }
  return { newBlocks, libraryIds, alreadyHere, newIds };
}

/** The file's name without its extension, made different from every library's name. */
export function uploadLibraryName(fileName: string, libraries: Library[]): string {
  const base = fileName.replace(/\.[^.]*$/, "").trim() || "Uploaded blocks";
  let name = base;
  for (let n = 2; libraryNameProblem(libraries, name) !== null; n++) name = `${base} (${n})`;
  return name;
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** "A", "A and B", "A, B and C". */
function listNames(names: string[]): string {
  return names.length <= 1
    ? names.join("")
    : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/**
 * What the upload did, counted against the chosen library: blocks added to it,
 * blocks it already had, and which of the added blocks are shared with other
 * libraries (the same block, so an edit shows in each).
 */
function summary(
  merge: UploadMerge,
  unreadable: number,
  target: Library,
  before: Set<string>,
  others: Library[],
): string {
  const addedIds = merge.libraryIds.filter((id) => !before.has(id));
  const alreadyThere = merge.libraryIds.length - addedIds.length;
  const isNew = new Set(merge.newBlocks.map((block) => block.id));
  const shared = addedIds.filter((id) => !isNew.has(id));
  const sharedWith = others
    .filter((library) => shared.some((id) => library.blockIds.includes(id)))
    .map((library) => library.name);

  const parts = [
    addedIds.length > 0
      ? `${count(addedIds.length, "block", "blocks")} added to ${target.name}.`
      : `Nothing new added to ${target.name}.`,
  ];
  if (shared.length > 0) {
    const where = sharedWith.length === 1 ? "both" : "each";
    parts.push(
      shared.length === 1
        ? `${addedIds.length === 1 ? "It" : "1 of them"} is also in ${listNames(sharedWith)}: the same block, so an edit shows in ${where}.`
        : `${shared.length === addedIds.length ? `All ${shared.length}` : `${shared.length} of them`} are also in ${listNames(sharedWith)}: the same blocks, so an edit shows in ${where}.`,
    );
  }
  if (alreadyThere > 0) {
    parts.push(
      addedIds.length === 0 && unreadable === 0
        ? `All ${alreadyThere} were already there.`
        : `${count(alreadyThere, "was", "were")} already there.`,
    );
  }
  if (merge.newIds > 0) {
    parts.push(
      `${count(merge.newIds, "had the id of a different block, so it was", "had the ids of different blocks, so they were")} given a new one.`,
    );
  }
  if (unreadable > 0) {
    parts.push(
      `${count(unreadable, "entry", "entries")} couldn't be read (a block needs a title, a body and a kind).`,
    );
  }
  return parts.join(" ");
}

/** Where uploaded blocks go: a new library named after the file, or the open one. */
export type UploadTarget = "new library" | "open library";

export interface UploadResult {
  blocks: Block[];
  libraryState: LibraryState;
  message: string;
}

/**
 * Adds the file's blocks to the app and lists them in the chosen library, which
 * is left open. A block the app already has is listed, not copied.
 */
export function applyUpload(
  pool: Block[],
  state: LibraryState,
  file: BlockFile,
  target: UploadTarget,
  newId?: () => string,
): UploadResult {
  const merge = mergeUpload(pool, file.blocks, newId);
  const chosen =
    target === "new library"
      ? createLibrary(uploadLibraryName(file.fileName, state.libraries))
      : (state.libraries.find((library) => library.id === state.activeId) ?? state.libraries[0]);
  const before = new Set(chosen.blockIds);
  const filled = {
    ...chosen,
    blockIds: [...chosen.blockIds, ...merge.libraryIds.filter((id) => !before.has(id))],
  };
  const libraries =
    target === "new library"
      ? [...state.libraries, filled]
      : state.libraries.map((library) => (library.id === filled.id ? filled : library));
  const others = state.libraries.filter((library) => library.id !== chosen.id);
  return {
    blocks: [...pool, ...merge.newBlocks],
    libraryState: { libraries, activeId: filled.id },
    message: summary(merge, file.unreadable, filled, before, others),
  };
}

/**
 * A file of blocks in the format `readBlockFile` reads: a JSON list with each
 * block's own fields only, in a fixed order, indented so the file can be read.
 */
export function blockFileText(blocks: Block[]): string {
  const entries = blocks.map(
    ({ id, title, body, kind, tags, trippedUp, createdAt, updatedAt }): Block => ({
      id,
      title,
      body,
      kind,
      tags,
      trippedUp,
      createdAt,
      updatedAt,
    }),
  );
  return `${JSON.stringify(entries, null, 2)}\n`;
}

/** A file name for a library's export: its name, without characters file names can't hold, plus .json. */
export function exportFileName(libraryName: string): string {
  const safe = libraryName.replace(/[/\\:*?"<>|]/g, "-").trim();
  return `${safe || "library"}.json`;
}
