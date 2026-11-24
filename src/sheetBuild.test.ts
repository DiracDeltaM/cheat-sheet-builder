import { describe, expect, it } from "vitest";
import type { Block } from "./block";
import { DEFAULT_FONT_PT } from "./layout";
import { buildLayout, chooseBlocks } from "./sheetBuild";
import { createSheet, withFontSize, withNeed } from "./sheets";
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
