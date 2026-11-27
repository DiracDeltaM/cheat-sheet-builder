import { describe, expect, it } from "vitest";
import type { Block } from "./block";
import { DEFAULT_FONT_PT } from "./layout";
import { buildLayout, chooseBlocks, putOnFit, swapOptions } from "./sheetBuild";
import { buildSheet, createSheet, takeOffSheet, withFontSize, withNeed } from "./sheets";
import { EMPTY_SHEET_SETTINGS } from "./sheetSettings";

function block(id: string, changes: Partial<Block> = {}): Block {
  return {
    id,
    title: id,
    body: "",
    kind: "theorem",
    tags: [],
    trippedUp: false,
    createdAt: 0,
    updatedAt: 0,
    ...changes,
  };
}

const sheet = createSheet("Midterm 3", "2026-12-05", EMPTY_SHEET_SETTINGS, "m3");
const now = new Date(2026, 11, 4).getTime();

/** Seven blocks, each so tall that a column holds just one: six columns, so one is cut. */
const candidates = ["a", "b", "c", "d", "e", "f", "g"].map((id) => block(id));
const blockHeights = new Map(candidates.map((b) => [b.id, 900]));
const choose = (forSheet = sheet, blocks = candidates) =>
  chooseBlocks({
    sheet: forSheet,
    candidates: blocks,
    views: [],
    now,
    blockHeights,
    headingHeight: 12,
    layout: buildLayout(forSheet),
  });

describe("buildLayout", () => {
  it("selects for three columns at the sheet's size, or the default size on Auto", () => {
    expect(buildLayout(sheet)).toEqual({ columnsPerSide: 3, fontSize: DEFAULT_FONT_PT });
    expect(buildLayout(withFontSize(sheet, 10))).toEqual({ columnsPerSide: 3, fontSize: 10 });
  });
});

describe("chooseBlocks", () => {
  it("keeps everything when everything fits", () => {
    expect(choose(sheet, candidates.slice(0, 6))).toEqual({
      blockIds: ["a", "b", "c", "d", "e", "f"],
      cut: [],
    });
  });

  it("cuts the block with the lowest need, and explains its value", () => {
    const result = choose(withNeed(sheet, "c", "low"));
    expect(result.blockIds).toEqual(["a", "b", "d", "e", "f", "g"]);
    expect(result.cut).toEqual([
      {
        blockId: "c",
        reason: "lower value",
        need: "low",
        unknown: true,
        spike: 0.5,
        value: expect.closeTo(0.5 * (1 - Math.exp(-1.1)), 6),
      },
    ]);
  });

  it("keeps a flagged block over an unflagged one worth more", () => {
    const flagged = candidates.map((b) => (b.id === "c" ? { ...b, trippedUp: true } : b));
    const result = choose(withNeed(withNeed(sheet, "c", "low"), "a", "normal"), flagged);
    expect(result.blockIds).toContain("c");
    expect(result.cut).toHaveLength(1);
  });
});

describe("swapOptions", () => {
  // Six 900-high blocks fill one column each, "s" (90 high) shares f's column,
  // and the cut "g" (950 high) needs a column of its own.
  const tall = ["a", "b", "c", "d", "e", "f"].map((id) => block(id));
  const pool = [...tall, block("s"), block("g")];
  const heights = new Map([
    ...tall.map((b): [string, number] => [b.id, 900]),
    ["s", 90],
    ["g", 950],
  ]);
  const built = buildSheet(
    withNeed(sheet, "d", "low"),
    pool,
    {
      blockIds: ["a", "b", "c", "d", "e", "f", "s"],
      cut: [
        {
          blockId: "g",
          reason: "lower value",
          value: 0.6,
          need: "normal",
          unknown: true,
          spike: 0.5,
        },
      ],
    },
    now,
  );
  const options = swapOptions({
    sheet: built,
    build: built.build!,
    blocks: pool,
    views: [],
    blockId: "g",
    blockHeights: heights,
    headingHeight: 12,
    layout: buildLayout(built),
  });

  it("offers only blocks whose removal makes room, lowest value first", () => {
    // Taking "s" off frees no column, so it isn't offered.
    expect(options.map((option) => option.blockId)).toEqual(["d", "a", "b", "c", "e", "f"]);
  });

  it("gives each option its value at the build", () => {
    expect(options[0]).toEqual({
      blockId: "d",
      need: "low",
      unknown: true,
      spike: 0.5,
      value: expect.closeTo(0.5 * (1 - Math.exp(-1.1)), 6),
    });
  });
});

describe("putOnFit", () => {
  // Twelve 490-high blocks fill the six columns two to a column (12 + 490 + 490 = 992
  // of 1008), and the cut "x" (600 high) needs a column with room for it.
  const pairs = Array.from({ length: 12 }, (_, index) => block(`p${index + 1}`));
  const pool = [...pairs, block("x"), block("huge")];
  const heights = new Map<string, number>([
    ...pairs.map((b): [string, number] => [b.id, 490]),
    ["x", 600],
    ["huge", 1000],
  ]);
  const built = buildSheet(
    sheet,
    pool,
    {
      blockIds: pairs.map((b) => b.id),
      cut: [
        {
          blockId: "x",
          reason: "lower value",
          value: 0.6,
          need: "normal",
          unknown: true,
          spike: 0.5,
        },
      ],
    },
    now,
  );
  const fitOf = (forSheet: typeof built, blockId = "x") =>
    putOnFit({
      sheet: forSheet,
      build: forSheet.build!,
      blocks: pool,
      blockId,
      blockHeights: heights,
      headingHeight: 12,
      layout: buildLayout(forSheet),
    });
  const takeOff = (forSheet: typeof built, blockId: string) =>
    takeOffSheet(forSheet, { blockId, value: 0.5, need: "normal", unknown: true, spike: 0.5 });
  // At the default 7pt, a line is 7 × 96/72 × 1.2 = 11.2 pixels.
  const LINE_PX = 7 * (96 / 72) * 1.2;

  it("estimates how short of room a block is, from the space left in the last column", () => {
    // x spills (600 high) with 1008 - 992 = 16 left at the bottom of the last column.
    expect(fitOf(built)).toEqual({ fits: false, linesShort: Math.ceil((600 - 16) / LINE_PX) });
  });

  it("needs two blocks taken off where one isn't enough", () => {
    const oneOff = takeOff(built, "p1");
    // The last column now holds one block (12 + 490 = 502), leaving 506: x is 94 pixels short.
    expect(fitOf(oneOff)).toEqual({ fits: false, linesShort: Math.ceil((600 - 506) / LINE_PX) });
    expect(fitOf(takeOff(oneOff, "p2"))).toEqual({ fits: true });
  });

  it("says when a block is taller than a column", () => {
    expect(fitOf(built, "huge")).toEqual({ fits: false, linesShort: null });
  });
});
