import { describe, expect, it } from "vitest";
import {
  DEFAULT_FONT_PT,
  MAX_COLUMNS_PER_SIDE,
  MAX_FONT_PT,
  chooseLayout,
  columnWidth,
  type SheetLayout,
} from "./layout";

/**
 * A stand-in for measuring: the content needs `amount × font size` of room,
 * and each column on side 1 holds `perColumn`.
 */
function fitsWhen(amount: number, perColumn: number) {
  return ({ columnsPerSide, fontSize }: SheetLayout) =>
    amount * fontSize <= columnsPerSide * perColumn;
}

describe("chooseLayout", () => {
  it("gives a sparse sheet one column at the largest font", () => {
    expect(chooseLayout(fitsWhen(1, 100), null)).toEqual({
      columnsPerSide: 1,
      fontSize: MAX_FONT_PT,
    });
  });

  it("uses more columns when that allows a larger font", () => {
    // One column holds this at 7.5 pt, two at 15 pt (capped at 12), so two wins.
    expect(chooseLayout(fitsWhen(10, 75), null)).toEqual({
      columnsPerSide: 2,
      fontSize: MAX_FONT_PT,
    });
  });

  it("prefers fewer columns when the font would be the same", () => {
    // At 12 pt the content needs 96: one column of 100 already holds it.
    expect(chooseLayout(fitsWhen(8, 100), null).columnsPerSide).toBe(1);
  });

  it("keeps the full layout at the default size when side 1 isn't enough", () => {
    expect(chooseLayout(fitsWhen(100, 10), null)).toEqual({
      columnsPerSide: MAX_COLUMNS_PER_SIDE,
      fontSize: DEFAULT_FONT_PT,
    });
  });

  it("keeps a manual font size and picks the fewest columns for it", () => {
    expect(chooseLayout(fitsWhen(10, 60), 9)).toEqual({ columnsPerSide: 2, fontSize: 9 });
    expect(chooseLayout(fitsWhen(100, 10), 9)).toEqual({ columnsPerSide: 3, fontSize: 9 });
  });
});

describe("columnWidth", () => {
  it("never narrows the full three-column layout", () => {
    expect(columnWidth({ columnsPerSide: 3, fontSize: 5 })).toBeCloseTo(
      columnWidth({ columnsPerSide: 3, fontSize: 12 }),
    );
  });

  it("keeps a single column to a readable line length", () => {
    expect(columnWidth({ columnsPerSide: 1, fontSize: 12 })).toBeLessThan(6);
  });
});
