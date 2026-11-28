import { describe, expect, it } from "vitest";
import type { Block } from "./block";
import {
  FIRST_LIBRARY_ID,
  FIRST_LIBRARY_NAME,
  blocksInLibraries,
  createLibrary,
  deleteLibrary,
  deletionImpact,
  libraryNameProblem,
  librariesWith,
  loadLibraries,
  parseLibraries,
  removeEverywhere,
  renameLibrary,
  reviewAfterDaysOf,
  saveLibraries,
  setMembership,
  setReviewAfterDays,
  type Library,
} from "./libraries";

function block(id: string): Block {
  return {
    id,
    title: id,
    body: "",
    kind: "other",
    tags: [],
    trippedUp: false,
    createdAt: 0,
    updatedAt: 0,
  };
}

const pool = [block("a"), block("b"), block("c")];

function fakeStore() {
  const items = new Map<string, string>();
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
  };
}

describe("parseLibraries", () => {
  it("puts every existing block in 'My library' the first time", () => {
    expect(parseLibraries(null, pool)).toEqual({
      libraries: [{ id: FIRST_LIBRARY_ID, name: FIRST_LIBRARY_NAME, blockIds: ["a", "b", "c"] }],
      activeId: FIRST_LIBRARY_ID,
    });
  });

  it("does the same for stored text it can't read", () => {
    expect(parseLibraries("not json", pool).libraries[0].blockIds).toEqual(["a", "b", "c"]);
  });

  it("drops ids of blocks that no longer exist, and puts blocks in no library in the first", () => {
    const raw = JSON.stringify({
      libraries: [
        { id: "m3", name: "Midterm 3", blockIds: ["a", "deleted", "a"] },
        { id: "f", name: "Final", blockIds: ["b"] },
      ],
      activeId: "f",
    });
    expect(parseLibraries(raw, pool)).toEqual({
      libraries: [
        { id: "m3", name: "Midterm 3", blockIds: ["a", "c"] },
        { id: "f", name: "Final", blockIds: ["b"] },
      ],
      activeId: "f",
    });
  });

  it("opens the first library when the stored active one is gone", () => {
    const raw = JSON.stringify({
      libraries: [{ id: "m3", name: "Midterm 3", blockIds: [] }],
      activeId: "deleted",
    });
    expect(parseLibraries(raw, []).activeId).toBe("m3");
  });

  it("skips libraries without an id, and names unnamed ones", () => {
    const raw = JSON.stringify({ libraries: [{ name: "No id" }, { id: "x", name: "  " }, 3] });
    expect(parseLibraries(raw, []).libraries).toEqual([
      { id: "x", name: "(unnamed)", blockIds: [] },
    ]);
  });
});

describe("libraryNameProblem", () => {
  const libraries: Library[] = [{ id: "m3", name: "Midterm 3", blockIds: [] }];

  it("rejects an empty name and one already taken, ignoring case", () => {
    expect(libraryNameProblem(libraries, "  ")).toBe("Give the library a name.");
    expect(libraryNameProblem(libraries, "midterm 3")).toBe(
      'There\'s already a library called "midterm 3".',
    );
    expect(libraryNameProblem(libraries, "Final")).toBeNull();
  });

  it("lets a library keep its own name when renamed", () => {
    expect(libraryNameProblem(libraries, "Midterm 3", "m3")).toBeNull();
  });
});

describe("changing libraries", () => {
  const mine: Library = { id: "mine", name: "My library", blockIds: ["a", "b"] };
  const midterm = createLibrary("  Midterm 3 ", "m3");

  it("creates an empty library with a trimmed name", () => {
    expect(midterm).toEqual({ id: "m3", name: "Midterm 3", blockIds: [] });
  });

  it("adds a block to a second library without copying it, and takes it out again", () => {
    const shared = setMembership([mine, midterm], "m3", "a", true);
    expect(librariesWith(shared, "a").map((library) => library.name)).toEqual([
      "My library",
      "Midterm 3",
    ]);
    const removed = setMembership(shared, "m3", "a", false);
    expect(librariesWith(removed, "a").map((library) => library.name)).toEqual(["My library"]);
  });

  it("doesn't list a block twice when it's added twice", () => {
    const twice = setMembership(setMembership([midterm], "m3", "a", true), "m3", "a", true);
    expect(twice[0].blockIds).toEqual(["a"]);
  });

  it("removes a block from every library", () => {
    const shared = setMembership([mine, midterm], "m3", "a", true);
    expect(librariesWith(removeEverywhere(shared, "a"), "a")).toEqual([]);
  });

  it("renames only the library asked for, and leaves the original unchanged", () => {
    const renamed = renameLibrary([mine, midterm], "m3", " Midterm three ");
    expect(renamed.map((library) => library.name)).toEqual(["My library", "Midterm three"]);
    expect(midterm.name).toBe("Midterm 3");
  });
});

describe("blocksInLibraries", () => {
  const libraries: Library[] = [
    { id: "m2", name: "Midterm 2", blockIds: ["c", "a"] },
    { id: "m3", name: "Midterm 3", blockIds: ["a", "b"] },
  ];

  it("gives a block in two chosen libraries once, in the pool's order", () => {
    expect(blocksInLibraries(pool, libraries, ["m2", "m3"]).map((b) => b.id)).toEqual([
      "a",
      "b",
      "c",
    ]);
  });

  it("gives only the chosen library's blocks", () => {
    expect(blocksInLibraries(pool, libraries, ["m3"]).map((b) => b.id)).toEqual(["a", "b"]);
  });

  it("gives nothing when no library is chosen", () => {
    expect(blocksInLibraries(pool, libraries, [])).toEqual([]);
  });
});

describe("saving and loading", () => {
  it("gives back what was saved, as after a reload", () => {
    const store = fakeStore();
    const state = {
      libraries: [
        { id: "mine", name: "My library", blockIds: ["a", "b", "c"] },
        { id: "m3", name: "Midterm 3", blockIds: ["a"] },
      ],
      activeId: "m3",
    };
    saveLibraries(state, store);
    expect(loadLibraries(pool, store)).toEqual(state);
  });
});

describe("review days", () => {
  it("are 7 until set, and kept per library through a save and reload", () => {
    const store = fakeStore();
    const libraries = [createLibrary("Midterm 3", "m3"), createLibrary("Final", "f")];
    expect(libraries.map(reviewAfterDaysOf)).toEqual([7, 7]);
    saveLibraries({ libraries: setReviewAfterDays(libraries, "m3", 3), activeId: "m3" }, store);
    expect(loadLibraries(pool, store).libraries.map(reviewAfterDaysOf)).toEqual([3, 7]);
  });

  it("go back to 7 when the saved number isn't a whole number of days in range", () => {
    const raw = JSON.stringify({
      libraries: [
        { id: "a", name: "A", blockIds: [], reviewAfterDays: 0 },
        { id: "b", name: "B", blockIds: [], reviewAfterDays: "3" },
        { id: "c", name: "C", blockIds: [], reviewAfterDays: 2.5 },
      ],
    });
    expect(parseLibraries(raw, []).libraries.map(reviewAfterDaysOf)).toEqual([7, 7, 7]);
  });
});

describe("deleting a library", () => {
  // "a" is shared by both libraries; "b" is only in Delete test, "c" only in My library.
  const state = {
    libraries: [
      { id: "mine", name: "My library", blockIds: ["a", "c"] },
      { id: "test", name: "Delete test", blockIds: ["a", "b"] },
    ],
    activeId: "test",
  };

  it("says which blocks would be deleted and which stay, and where", () => {
    expect(deletionImpact(state.libraries, "test")).toEqual({
      onlyHere: ["b"],
      shared: ["a"],
      sharedWith: ["My library"],
    });
  });

  it("deletes the library and its only-here blocks, keeps shared ones, and opens what's left", () => {
    const result = deleteLibrary(pool, state, "test");
    expect(result.blocks.map((b) => b.id)).toEqual(["a", "c"]);
    expect(result.libraryState).toEqual({
      libraries: [{ id: "mine", name: "My library", blockIds: ["a", "c"] }],
      activeId: "mine",
    });
  });

  it("keeps the open library open when another one is deleted", () => {
    const result = deleteLibrary(pool, { ...state, activeId: "mine" }, "test");
    expect(result.libraryState.activeId).toBe("mine");
  });

  it("leaves a fresh, empty My library when the last one is deleted", () => {
    const only = {
      libraries: [{ id: "f", name: "Final", blockIds: ["a", "b", "c"] }],
      activeId: "f",
    };
    const result = deleteLibrary(pool, only, "f", "fresh");
    expect(result.blocks).toEqual([]);
    expect(result.libraryState).toEqual({
      libraries: [{ id: "fresh", name: FIRST_LIBRARY_NAME, blockIds: [] }],
      activeId: "fresh",
    });
  });
});
