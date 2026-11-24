import { describe, expect, it } from "vitest";
import type { Block } from "./block";
import { loadBlocks, parseLibrary, saveBlocks } from "./storage";

const fullBlock: Block = {
  id: "b1",
  title: "Definition of a limit",
  body: String.raw`\lim_{n\to\infty} a_n = L`,
  kind: "definition",
  tags: ["sequences", "unit 2"],
  trippedUp: true,
  createdAt: 1000,
  updatedAt: 2000,
};

describe("parseLibrary", () => {
  it("returns an empty library on a first visit", () => {
    expect(parseLibrary(null)).toEqual({ blocks: [], unreadable: false });
  });

  it("reports text that is not valid JSON as unreadable", () => {
    expect(parseLibrary("{not json")).toEqual({ blocks: [], unreadable: true });
  });

  it("reports JSON that is not a list of blocks as unreadable", () => {
    expect(parseLibrary('{"title": "oops"}')).toEqual({ blocks: [], unreadable: true });
  });

  it("loads a complete block unchanged", () => {
    expect(parseLibrary(JSON.stringify([fullBlock]))).toEqual({
      blocks: [fullBlock],
      unreadable: false,
    });
  });

  it("fills in defaults for fields an older version did not save", () => {
    const { id, title, body, createdAt } = fullBlock;
    const result = parseLibrary(JSON.stringify([{ id, title, body, createdAt }]));
    expect(result.unreadable).toBe(false);
    expect(result.blocks).toEqual([
      {
        id,
        title,
        body,
        createdAt,
        kind: "other",
        tags: [],
        trippedUp: false,
        updatedAt: createdAt,
      },
    ]);
  });

  it("keeps a block whose title and body are missing or the wrong type", () => {
    const result = parseLibrary(JSON.stringify([{ ...fullBlock, title: 42, body: undefined }]));
    expect(result.blocks[0].title).toBe("(untitled)");
    expect(result.blocks[0].body).toBe("");
  });

  it("replaces an unknown kind with other", () => {
    const result = parseLibrary(JSON.stringify([{ ...fullBlock, kind: "lemma" }]));
    expect(result.blocks[0].kind).toBe("other");
  });

  it("gives blocks without an id distinct new ids and a creation time", () => {
    const result = parseLibrary(JSON.stringify([{ title: "A" }, { title: "B" }]));
    const [a, b] = result.blocks;
    expect(a.id).not.toBe("");
    expect(a.id).not.toBe(b.id);
    expect(typeof a.createdAt).toBe("number");
  });

  it("drops entries that are not objects but keeps the rest, and reports the loss", () => {
    const result = parseLibrary(JSON.stringify([5, null, fullBlock]));
    expect(result).toEqual({ blocks: [fullBlock], unreadable: true });
  });
});

/** An in-memory stand-in for localStorage. */
function fakeStore(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
  };
}

describe("loadBlocks and saveBlocks", () => {
  it("returns what was saved", () => {
    const store = fakeStore();
    saveBlocks([fullBlock], store);
    expect(loadBlocks(store)).toEqual({ blocks: [fullBlock], backupKey: null });
  });

  it("starts empty on a first visit without making a backup", () => {
    const store = fakeStore();
    expect(loadBlocks(store)).toEqual({ blocks: [], backupKey: null });
    expect(store.data.size).toBe(0);
  });

  it("backs up unreadable data once, then loads cleanly", () => {
    const corrupted = "{not json";
    const store = fakeStore({ "cheat-sheet-builder/library": corrupted });

    const first = loadBlocks(store);
    expect(first.backupKey).not.toBeNull();
    expect(store.data.get(first.backupKey!)).toBe(corrupted);

    expect(loadBlocks(store).backupKey).toBeNull();
  });
});
