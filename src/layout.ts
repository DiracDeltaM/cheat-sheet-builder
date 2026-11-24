// The sheet's geometry, in inches. CSS inches are 96 pixels on screen and real inches in print.
export const PIXELS_PER_INCH = 96;
export const PAGE_WIDTH = 8.5;
export const PAGE_HEIGHT = 11;
export const PAGE_MARGIN = 0.25;
export const COLUMN_GAP = 0.15;
export const MAX_COLUMNS_PER_SIDE = 3;
export const SIDES = 2;
export const COLUMN_HEIGHT = PAGE_HEIGHT - 2 * PAGE_MARGIN;

export const DEFAULT_FONT_PT = 7;
export const MIN_FONT_PT = 5;
export const MAX_FONT_PT = 12;
export const FONT_STEP_PT = 0.5;

/** The longest comfortable line, in ems: about 65 characters. */
const MAX_LINE_EMS = 32;
const POINTS_PER_INCH = 72;

export interface SheetLayout {
  columnsPerSide: number;
  fontSize: number;
}

/**
 * A column's width in inches: an equal share of the page across. With fewer
 * than the full three columns, it's also kept to a comfortable line length at
 * the layout's font size, so a sparse sheet doesn't stretch lines across the page.
 */
export function columnWidth({ columnsPerSide, fontSize }: SheetLayout): number {
  const share = (PAGE_WIDTH - 2 * PAGE_MARGIN - (columnsPerSide - 1) * COLUMN_GAP) / columnsPerSide;
  if (columnsPerSide === MAX_COLUMNS_PER_SIDE) return share;
  return Math.min(share, (MAX_LINE_EMS * fontSize) / POINTS_PER_INCH);
}

/**
 * Picks the sheet's layout. With a font size the user chose, it's the fewest
 * columns that hold everything on side 1 at that size. Otherwise it's the
 * largest font, from the default up to the maximum, at which everything fits on
 * side 1, with the fewest columns for that font. A sheet that doesn't fit on
 * side 1 at the default gets all three columns at the default, as before.
 */
export function chooseLayout(
  fitsOnFirstSide: (layout: SheetLayout) => boolean,
  manualFontSize: number | null,
): SheetLayout {
  const full: SheetLayout = { columnsPerSide: MAX_COLUMNS_PER_SIDE, fontSize: DEFAULT_FONT_PT };

  if (manualFontSize !== null) {
    for (let columnsPerSide = 1; columnsPerSide < MAX_COLUMNS_PER_SIDE; columnsPerSide++) {
      const layout = { columnsPerSide, fontSize: manualFontSize };
      if (fitsOnFirstSide(layout)) return layout;
    }
    return { columnsPerSide: MAX_COLUMNS_PER_SIDE, fontSize: manualFontSize };
  }

  // Fewer columns hold less than three at the same size, so this check rules them all out.
  if (!fitsOnFirstSide(full)) return full;

  // Going from fewer columns to more and keeping only strictly larger fonts makes ties go to fewer columns.
  let best: SheetLayout | null = null;
  for (let columnsPerSide = 1; columnsPerSide <= MAX_COLUMNS_PER_SIDE; columnsPerSide++) {
    const fontSize = largestFittingFont(fitsOnFirstSide, columnsPerSide);
    if (fontSize !== null && (best === null || fontSize > best.fontSize)) {
      best = { columnsPerSide, fontSize };
    }
  }
  return best ?? full;
}

/**
 * The largest font, in steps from the default to the maximum, at which
 * everything fits on side 1 in this many columns, or null if not even the
 * default does. A binary search, since bigger text never takes less room.
 */
function largestFittingFont(
  fitsOnFirstSide: (layout: SheetLayout) => boolean,
  columnsPerSide: number,
): number | null {
  const fontAt = (step: number) => DEFAULT_FONT_PT + step * FONT_STEP_PT;
  const fits = (step: number) => fitsOnFirstSide({ columnsPerSide, fontSize: fontAt(step) });
  if (!fits(0)) return null;

  let low = 0; // always fits
  let high = Math.round((MAX_FONT_PT - DEFAULT_FONT_PT) / FONT_STEP_PT);
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (fits(middle)) low = middle;
    else high = middle - 1;
  }
  return fontAt(low);
}
