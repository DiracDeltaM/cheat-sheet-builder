import { describe, expect, it } from "vitest";
import type { Block } from "./block";
import {
  buildSheet,
  builtBlocks,
  changesSinceBuild,
  createSheet,
  deleteSheet,
  isExamDate,
  loadSheets,
  handChangeCount,
  offSheet,
  parseSheets,
  putOnSheet,
  saveSheets,
  sheetProblem,
  swapBlocks,
  takeOffSheet,
  updateSheet,
  withNeed,
  withFontSize,
  type BlockValueAtBuild,
  type CutEntry,
  type Needs,
  type SheetBuild,
  type SheetState,
} from "./sheets";
import { EMPTY_SHEET_SETTINGS } from "./sheetSettings";

function fakeStore() {
  const items = new Map<string, string>();
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
  };
}

function block(id: string): Block {
  return {
    id,
    title: id,
    body: "",
    kind: "theorem",
    tags: [],
    trippedUp: false,
    createdAt: 0,
    updatedAt: 0,
  };
}

/** A build that chose from `candidateIds` and kept `blockIds`, with nothing else set. */
function aBuild(candidateIds: string[], blockIds = candidateIds): SheetBuild {
  return {
    builtAt: 0,
    candidateIds,
    blockIds,
    cut: [],
    needs: {},
    fontSize: null,
    flaggedIds: [],
    putOn: [],
    takenOff: [],
  };
}

/** Everything chosen, nothing cut, as before the selection existed. */
const allOf = (blocks: Block[]) => ({ blockIds: blocks.map((b) => b.id), cut: [] });

const at = (needs: Needs, fontSize: number | null = null) => ({ needs, fontSize });

const midterm = createSheet("Midterm 3", "2026-12-05", EMPTY_SHEET_SETTINGS, "m3");
const final = createSheet("Final", "2026-12-15", EMPTY_SHEET_SETTINGS, "final");

describe("isExamDate", () => {
  it("accepts a real date in the date input's form", () => {
    expect(isExamDate("2026-12-05")).toBe(true);
    expect(isExamDate("2028-02-29")).toBe(true);
  });

  it("rejects empty text, other forms and dates that don't exist", () => {
    expect(isExamDate("")).toBe(false);
    expect(isExamDate("12/05/2026")).toBe(false);
    expect(isExamDate("2026-02-30")).toBe(false);
    expect(isExamDate("2026-13-01")).toBe(false);
  });
});

describe("sheetProblem", () => {
  it("needs a name and a date", () => {
    expect(sheetProblem([], "  ", "2026-12-05")).toMatch(/name/);
    expect(sheetProblem([], "Midterm 3", "")).toMatch(/date/);
    expect(sheetProblem([], "Midterm 3", "2026-12-05")).toBeNull();
  });

  it("rejects a name another sheet has, ignoring case, but lets a sheet keep its own", () => {
    expect(sheetProblem([midterm], "midterm 3", "2026-12-05")).toMatch(/already/);
    expect(sheetProblem([midterm], "Midterm 3", "2026-12-06", "m3")).toBeNull();
  });
});

describe("createSheet", () => {
  it("starts unbuilt, with the headings and libraries it is given", () => {
    const start = { headingOverrides: { a: "GCD" }, libraryIds: ["lib"] };
    expect(createSheet(" Final ", "2026-12-15", start, "f")).toEqual({
      id: "f",
      name: "Final",
      examDate: "2026-12-15",
      headingOverrides: { a: "GCD" },
      libraryIds: ["lib"],
      needs: {},
      fontSize: null,
      build: null,
    });
  });
});

describe("building", () => {
  const blocks = [block("a"), block("b"), block("c")];

  it("saves the candidates, what was chosen and cut, and the inputs, with the time", () => {
    const cut = [
      {
        blockId: "c",
        reason: "lower value" as const,
        value: 0.4,
        need: "normal" as const,
        unknown: true,
        spike: 0.5,
      },
    ];
    const built = buildSheet(
      withFontSize(midterm, 10),
      [blocks[0], blocks[2]],
      {
        blockIds: ["a"],
        cut,
      },
      1000,
    );
    expect(built.build).toEqual({
      builtAt: 1000,
      candidateIds: ["a", "c"],
      blockIds: ["a"],
      cut,
      needs: {},
      fontSize: 10,
      flaggedIds: [],
      putOn: [],
      takenOff: [],
    });
  });

  it("shows only built blocks that still exist, in the library's order", () => {
    const build = aBuild(["c", "gone", "a"]);
    expect(builtBlocks(build, blocks).map((b) => b.id)).toEqual(["a", "c"]);
  });

  it("notices blocks added to, removed from or deleted from the sheet's libraries", () => {
    const build = aBuild(["a", "b"]);
    expect(changesSinceBuild(build, [blocks[0], blocks[1]], at({}))).toEqual([]);
    expect(changesSinceBuild(build, blocks, at({}))).toEqual(["blocks"]);
    expect(changesSinceBuild(build, [blocks[0]], at({}))).toEqual(["blocks"]);
    expect(changesSinceBuild(build, [blocks[0], blocks[2]], at({}))).toEqual(["blocks"]);
  });

  it("compares with the candidates, not the chosen blocks, so a cut block isn't a change", () => {
    const build = aBuild(["a", "b"], ["a"]);
    expect(changesSinceBuild(build, [blocks[0], blocks[1]], at({}))).toEqual([]);
  });

  it("notices a block marked or unmarked 'trips me up' since the build", () => {
    const flagged = { ...blocks[0], trippedUp: true };
    expect(changesSinceBuild(aBuild(["a"]), [flagged], at({}))).toEqual(["flags"]);
    const build = buildSheet(midterm, [flagged], allOf([flagged])).build;
    if (build === null) throw new Error("buildSheet left the sheet unbuilt");
    expect(changesSinceBuild(build, [flagged], at({}))).toEqual([]);
    expect(changesSinceBuild(build, [blocks[0]], at({}))).toEqual(["flags"]);
  });

  it("doesn't compare marks for a build from before they were saved", () => {
    const old = { ...aBuild(["a"]), flaggedIds: null };
    expect(changesSinceBuild(old, [{ ...blocks[0], trippedUp: true }], at({}))).toEqual([]);
  });

  it("notices a font size changed since the build", () => {
    expect(changesSinceBuild(aBuild(["a"]), [blocks[0]], at({}, 10))).toEqual(["font size"]);
  });

  it("doesn't count edited text as a change, since the sheet shows the current text", () => {
    expect(changesSinceBuild(aBuild(["a"]), [{ ...blocks[0], body: "rewritten" }], at({}))).toEqual(
      [],
    );
  });
});

describe("need", () => {
  it("stores only the blocks not at normal", () => {
    let sheet = withNeed(midterm, "a", "high");
    sheet = withNeed(sheet, "b", "low");
    expect(sheet.needs).toEqual({ a: "high", b: "low" });
    expect(withNeed(sheet, "a", "normal").needs).toEqual({ b: "low" });
  });

  it("starts at normal for every block on a new sheet, whatever other sheets say", () => {
    withNeed(midterm, "a", "high");
    expect(createSheet("Final", "2026-12-15", EMPTY_SHEET_SETTINGS).needs).toEqual({});
  });

  it("is saved by a build, and changing it afterwards shows as a change", () => {
    const built = buildSheet(withNeed(midterm, "a", "high"), [block("a")], allOf([block("a")]), 1);
    const build = built.build;
    if (build === null) throw new Error("buildSheet left the sheet unbuilt");
    expect(build.needs).toEqual({ a: "high" });
    expect(changesSinceBuild(build, [block("a")], built)).toEqual([]);
    expect(changesSinceBuild(build, [block("a")], withNeed(built, "a", "low"))).toEqual(["need"]);
    expect(changesSinceBuild(build, [block("a")], withNeed(built, "b", "high"))).toEqual(["need"]);
  });

  it("reports added blocks and changed need together", () => {
    expect(changesSinceBuild(aBuild(["a"]), [block("a"), block("b")], at({ a: "low" }))).toEqual([
      "blocks",
      "need",
    ]);
  });

  it("reads anything but low and high as normal when loading", () => {
    const raw = JSON.stringify({
      sheets: [{ ...midterm, needs: { a: "high", b: "medium", c: 3, d: "low" } }],
    });
    expect(parseSheets(raw).sheets[0].needs).toEqual({ a: "high", d: "low" });
  });
});

describe("changing the sheet by hand", () => {
  const pool = [block("a"), block("b"), block("c"), block("d")];
  const valueAt = (blockId: string, value: number): BlockValueAtBuild => ({
    blockId,
    value,
    need: "normal",
    unknown: true,
    spike: 0.5,
  });
  const cutFor = (blockId: string, value: number): CutEntry => ({
    ...valueAt(blockId, value),
    reason: "lower value",
  });
  const takenOff = (blockId: string, value: number) => ({
    ...valueAt(blockId, value),
    reason: "taken off",
  });
  const cut = [cutFor("c", 0.3), cutFor("d", 0.2)];
  const built = buildSheet(midterm, pool, { blockIds: ["a", "b"], cut }, 1);
  const onSheet = (sheet: typeof built) => builtBlocks(sheet.build!, pool).map((b) => b.id);

  it("takes two blocks off and puts one on, listing both as taken off", () => {
    const twoOff = takeOffSheet(takeOffSheet(built, valueAt("a", 0.5)), valueAt("b", 0.4));
    const changed = putOnSheet(twoOff, "c");
    expect(onSheet(changed)).toEqual(["c"]);
    expect(offSheet(changed.build!)).toEqual([
      cutFor("d", 0.2),
      takenOff("a", 0.5),
      takenOff("b", 0.4),
    ]);
    expect(handChangeCount(changed.build!)).toBe(3);
  });

  it("restores the build exactly when every change is undone", () => {
    const changed = putOnSheet(takeOffSheet(built, valueAt("a", 0.5)), "c");
    // Taking off a block put on by hand, and putting back one taken off, undo each change.
    const undone = putOnSheet(takeOffSheet(changed, valueAt("c", 0.3)), "a");
    expect(undone.build).toEqual(built.build);
    expect(offSheet(undone.build!)).toEqual(cut);
  });

  it("swaps by taking one block off and putting the other on", () => {
    const swapped = swapBlocks(built, "c", valueAt("a", 0.5));
    expect(swapped).toEqual(putOnSheet(takeOffSheet(built, valueAt("a", 0.5)), "c"));
    expect(onSheet(swapped)).toEqual(["b", "c"]);
    expect(swapBlocks(swapped, "a", valueAt("c", 0.3)).build).toEqual(built.build);
  });

  it("ignores a change that doesn't fit where the block is", () => {
    expect(takeOffSheet(built, valueAt("c", 0.3))).toBe(built);
    expect(putOnSheet(built, "a")).toBe(built);
    expect(putOnSheet(built, "unknown")).toBe(built);
    expect(swapBlocks(built, "a", valueAt("b", 0.5))).toBe(built);
    expect(swapBlocks(built, "c", valueAt("d", 0.2))).toBe(built);
    expect(takeOffSheet(midterm, valueAt("a", 0.5))).toBe(midterm);
    expect(putOnSheet(midterm, "c")).toBe(midterm);
  });

  it("keeps changes through a reload, and drops ones that no longer fit the build", () => {
    const store = fakeStore();
    const changed = putOnSheet(takeOffSheet(built, valueAt("a", 0.5)), "c");
    saveSheets({ sheets: [changed], activeId: "m3" }, store);
    expect(loadSheets(store).sheets[0]).toEqual(changed);

    const bad = {
      // Not cut, cut but twice, and not an id.
      putOn: ["a", "d", "d", 7],
      // Not chosen, chosen but twice, and not a value.
      takenOff: [valueAt("c", 0.3), valueAt("b", 0.4), valueAt("b", 0.4), "b"],
    };
    const raw = JSON.stringify({ sheets: [{ ...built, build: { ...built.build, ...bad } }] });
    const read = parseSheets(raw).sheets[0].build!;
    expect(read.putOn).toEqual(["d"]);
    expect(read.takenOff).toEqual([valueAt("b", 0.4)]);
  });

  it("reads each swap saved before Take off and Put on as one of each", () => {
    const swaps = [{ swapIn: "c", swapOut: valueAt("a", 0.5) }];
    const oldBuild = { builtAt: 1, blockIds: ["a", "b"], cut, swaps };
    const raw = JSON.stringify({ sheets: [{ ...built, build: oldBuild }] });
    const read = parseSheets(raw).sheets[0].build!;
    expect(read.putOn).toEqual(["c"]);
    expect(read.takenOff).toEqual([valueAt("a", 0.5)]);
  });

  it("starts with no changes by hand after a rebuild", () => {
    const changed = putOnSheet(takeOffSheet(built, valueAt("a", 0.5)), "c");
    const rebuilt = buildSheet(changed, pool, { blockIds: ["a", "b"], cut }, 2).build!;
    expect(handChangeCount(rebuilt)).toBe(0);
  });
});

describe("updating and deleting", () => {
  const state: SheetState = { sheets: [midterm, final], activeId: "m3" };

  it("changes only the sheet named", () => {
    const next = updateSheet(state, "final", (sheet) => ({ ...sheet, name: "Final exam" }));
    expect(next.sheets.map((sheet) => sheet.name)).toEqual(["Midterm 3", "Final exam"]);
  });

  it("opens the first remaining sheet when the open one is deleted", () => {
    expect(deleteSheet(state, "m3")).toEqual({ sheets: [final], activeId: "final" });
    expect(deleteSheet(state, "final").activeId).toBe("m3");
    expect(deleteSheet({ sheets: [midterm], activeId: "m3" }, "m3")).toEqual({
      sheets: [],
      activeId: null,
    });
  });
});

describe("saving and loading", () => {
  it("gives back what was saved, builds included, as after a reload", () => {
    const store = fakeStore();
    const state: SheetState = {
      sheets: [buildSheet(withFontSize(midterm, 9.5), [block("a")], allOf([block("a")]), 5), final],
      activeId: "final",
    };
    saveSheets(state, store);
    expect(loadSheets(store)).toEqual(state);
  });

  it("starts with no sheets", () => {
    expect(loadSheets(fakeStore())).toEqual({ sheets: [], activeId: null });
    expect(parseSheets("not json")).toEqual({ sheets: [], activeId: null });
  });

  it("drops sheets without a name or a real date, and opens the first if the open one is gone", () => {
    const raw = JSON.stringify({
      sheets: [{ ...midterm, name: "" }, { ...midterm, id: "x", examDate: "soon" }, final],
      activeId: "m3",
    });
    expect(parseSheets(raw)).toEqual({ sheets: [final], activeId: "final" });
  });

  it("reads a build from before the selection as having chosen every candidate", () => {
    const old = { builtAt: 3, blockIds: ["a", "b"], needs: { a: "high" } };
    const raw = JSON.stringify({ sheets: [{ ...midterm, build: old }] });
    expect(parseSheets(raw).sheets[0].build).toEqual({
      builtAt: 3,
      candidateIds: ["a", "b"],
      blockIds: ["a", "b"],
      cut: [],
      needs: { a: "high" },
      fontSize: null,
      flaggedIds: null,
      putOn: [],
      takenOff: [],
    });
  });

  it("reads a font size outside 5–12pt, or not a number, as Auto", () => {
    const raw = JSON.stringify({
      sheets: [
        { ...midterm, fontSize: 40 },
        { ...final, fontSize: "big" },
      ],
    });
    expect(parseSheets(raw).sheets.map((sheet) => sheet.fontSize)).toEqual([null, null]);
  });

  it("treats a build it can't read as not built", () => {
    const raw = JSON.stringify({ sheets: [{ ...midterm, build: { blockIds: "a" } }] });
    expect(parseSheets(raw).sheets[0].build).toBeNull();
  });
});
