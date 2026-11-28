import { BLOCK_KINDS } from "./block";
import type { Block, BlockKind } from "./block";

export interface ParseResult {
  /** Every block that could be recovered, with defaults filled in for missing fields. */
  blocks: Block[];
  /** True if anything could not be read (bad JSON, or an entry that was dropped), so the raw text should be backed up. */
  unreadable: boolean;
}
function isBlockKind(x: unknown): x is BlockKind {
  return (BLOCK_KINDS as readonly unknown[]).includes(x);
}
/** Reads one stored block, filling in defaults for missing or malformed fields; null if it isn't an object. */
export function toBlock(entry: unknown): Block | null {
  if (typeof entry !== "object" || entry === null) {
    return null; // not an object: the caller drops it
  }
  const obj = entry as Record<string, unknown>;
  const createdAt = typeof obj.createdAt === "number" ? obj.createdAt : Date.now();
  return {
    id: typeof obj.id === "string" ? obj.id : crypto.randomUUID(),
    title: typeof obj.title === "string" ? obj.title : "(untitled)",
    createdAt,
    body: typeof obj.body === "string" ? obj.body : "",
    kind: isBlockKind(obj.kind) ? obj.kind : "other",
    tags:
      Array.isArray(obj.tags) && obj.tags.every((tag) => typeof tag === "string") ? obj.tags : [],
    trippedUp: typeof obj.trippedUp === "boolean" ? obj.trippedUp : false,
    updatedAt: typeof obj.updatedAt === "number" ? obj.updatedAt : createdAt,
  };
}
/**
 * Turns the text stored in localStorage (or null if nothing is stored) into blocks.
 * Never throws: bad data is reported through `unreadable` instead.
 */
export function parseLibrary(raw: string | null): ParseResult {
  if (raw === null) {
    return {
      blocks: [],
      unreadable: false,
    };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {
      blocks: [],
      unreadable: true,
    };
  }
  if (!Array.isArray(parsed)) {
    return { blocks: [], unreadable: true };
  }
  const blocks: Block[] = [];
  let dropped = false;
  for (const entry of parsed) {
    const block = toBlock(entry);
    if (block === null) {
      dropped = true;
    } else {
      blocks.push(block);
    }
  }
  return { blocks, unreadable: dropped };
}

const LIBRARY_KEY = "cheat-sheet-builder/library";
const BACKUP_KEY_PREFIX = "cheat-sheet-builder/backup/";

/** The part of the browser's Storage API this module needs, so tests can pass a fake. */
export type KeyValueStore = Pick<Storage, "getItem" | "setItem">;

export interface LoadResult {
  blocks: Block[];
  /** Key of the backup made this load, if some saved data could not be read; the UI should warn. */
  backupKey: string | null;
}

/**
 * Reads the library. If any of it was unreadable, the raw text is copied to a timestamped backup
 * key and the cleaned library is written back, so the backup happens once rather than on every load.
 */
export function loadBlocks(store: KeyValueStore = localStorage): LoadResult {
  const raw = store.getItem(LIBRARY_KEY);
  const { blocks, unreadable } = parseLibrary(raw);
  if (!unreadable || raw === null) {
    return { blocks, backupKey: null };
  }
  const backupKey = BACKUP_KEY_PREFIX + new Date().toISOString();
  store.setItem(backupKey, raw);
  saveBlocks(blocks, store);
  return { blocks, backupKey };
}

/** Writes the whole library. Throws if the browser refuses, for example when storage is full. */
export function saveBlocks(blocks: Block[], store: KeyValueStore = localStorage): void {
  store.setItem(LIBRARY_KEY, JSON.stringify(blocks));
}
