import type { Block } from "./block";
import { groupByTag } from "./group";
import {
  COLUMN_HEIGHT,
  DEFAULT_FONT_PT,
  MAX_COLUMNS_PER_SIDE,
  PIXELS_PER_INCH,
  SIDES,
  type SheetLayout,
} from "./layout";
import { packColumns, type Packing } from "./pack";
import { selectBlocks, type Candidate } from "./select";
import {
  needOf,
  onSheetIds,
  type BlockValueAtBuild,
  type ChosenBlocks,
  type CutEntry,
  type Sheet,
  type SheetBuild,
} from "./sheets";
import { valueOf } from "./value";
import type { ViewEntry } from "./viewLog";

/**
 * The layout a build selects for: all three columns on both sides, at the
 * sheet's font size, or the default size when it is on Auto (so with Auto,
 * nothing is cut if everything fits at the default).
 */
export function buildLayout(sheet: Pick<Sheet, "fontSize">): SheetLayout {
  return { columnsPerSide: MAX_COLUMNS_PER_SIDE, fontSize: sheet.fontSize ?? DEFAULT_FONT_PT };
}

export interface ChooseInput {
  sheet: Sheet;
  /** The blocks in the sheet's libraries, in library order. */
  candidates: Block[];
  views: ViewEntry[];
  /** The build's time: views after it don't count. */
  now: number;
  blockHeights: Map<string, number>;
  headingHeight: number;
  layout: SheetLayout;
}

const COLUMN_HEIGHT_PX = COLUMN_HEIGHT * PIXELS_PER_INCH;

/** Pixels per point: CSS has 96 pixels and 72 points to the inch. */
const PIXELS_PER_POINT = PIXELS_PER_INCH / 72;
/** The sheet's line height, as a multiple of its font size (`.sheet-area` in style.css). */
const SHEET_LINE_HEIGHT = 1.2;

/**
 * These blocks on both sides at this layout, grouped under the sheet's headings
 * and packed by the real packer. `blocks` must be in the pool's order, as the
 * sheet draws them.
 */
function packOnSheet(
  blocks: Block[],
  sheet: Sheet,
  blockHeights: Map<string, number>,
  headingHeight: number,
  layout: SheetLayout,
): Packing {
  const groups = groupByTag(blocks, sheet.headingOverrides);
  const heightOf = (block: Block) => blockHeights.get(block.id) ?? 0;
  const columnCount = layout.columnsPerSide * SIDES;
  return packColumns(groups, heightOf, headingHeight, COLUMN_HEIGHT_PX, columnCount);
}

function fitsOnSheet(
  blocks: Block[],
  sheet: Sheet,
  blockHeights: Map<string, number>,
  headingHeight: number,
  layout: SheetLayout,
): boolean {
  return packOnSheet(blocks, sheet, blockHeights, headingHeight, layout).overflow.length === 0;
}

/**
 * Values every candidate for this sheet and chooses which go on it, packing each
 * possible choice with the real heading rule and packer.
 */
export function chooseBlocks(input: ChooseInput): ChosenBlocks {
  const { sheet, candidates, blockHeights, headingHeight, layout } = input;
  const heightOf = (block: Block) => blockHeights.get(block.id) ?? 0;
  const columnCount = layout.columnsPerSide * SIDES;

  const values = new Map(
    candidates.map((block) => [
      block.id,
      valueOf(block, needOf(sheet.needs, block.id), input.views, sheet.examDate, input.now),
    ]),
  );
  const headings = new Map(
    groupByTag(candidates, sheet.headingOverrides).flatMap((group) =>
      group.blocks.map((block) => [block.id, group.tag]),
    ),
  );
  const selection = selectBlocks(
    candidates.map((block): Candidate => ({
      block,
      value: values.get(block.id)?.value ?? 0,
      height: heightOf(block),
    })),
    {
      fits: (blocks) => {
        const wanted = new Set(blocks.map((block) => block.id));
        const chosen = candidates.filter((block) => wanted.has(block.id));
        return fitsOnSheet(chosen, sheet, blockHeights, headingHeight, layout);
      },
      headingOf: (block) => headings.get(block.id) ?? null,
      headingHeight,
      capacity: COLUMN_HEIGHT_PX * columnCount,
    },
  );

  return {
    blockIds: selection.chosen,
    cut: selection.cut.map(({ blockId, reason }): CutEntry => {
      const value = values.get(blockId);
      return {
        blockId,
        reason,
        value: value?.value ?? 0,
        need: needOf(sheet.needs, blockId),
        unknown: value?.unknown ?? true,
        ...(value?.skipped && { skipped: true }),
        spike: value?.spike ?? 0,
      };
    }),
  };
}

/** A block off the sheet to put on it, and the sheet as it is now. */
export interface PutOnInput {
  sheet: Sheet;
  build: SheetBuild;
  /** Every block, in the pool's order; blocks deleted since the build are simply absent. */
  blocks: Block[];
  /** The block to put on the sheet. */
  blockId: string;
  /** Heights now, at the sheet's current layout, since the sheet shows the current text. */
  blockHeights: Map<string, number>;
  headingHeight: number;
  layout: SheetLayout;
}

/**
 * Whether a block fits on the sheet now. When it doesn't, `linesShort` is about
 * how many lines too little room there is, or null if it is taller than a column.
 */
export type PutOnFit = { fits: true } | { fits: false; linesShort: number | null };

/**
 * Whether `blockId` fits on the sheet as it is now, checked with the real
 * packer, and if not, about how short of room it is: the height of the blocks
 * that spill past the last column, less the space left at the bottom of that
 * column. Only an estimate, since space freed earlier in the sheet can stay
 * stuck at the bottom of a column (Madhav's point, 2026-11-27).
 */
export function putOnFit(input: PutOnInput): PutOnFit {
  const { sheet, build, blocks, blockId, blockHeights, headingHeight, layout } = input;
  const onSheet = new Set([...onSheetIds(build), blockId]);
  const packing = packOnSheet(
    blocks.filter((block) => onSheet.has(block.id)),
    sheet,
    blockHeights,
    headingHeight,
    layout,
  );
  if (packing.overflow.length === 0) return { fits: true };
  if (packing.overflow.some((entry) => entry.reason === "taller than a column")) {
    return { fits: false, linesShort: null };
  }
  const spilled = packing.overflow.reduce(
    (sum, entry) => sum + (blockHeights.get(entry.block.id) ?? 0),
    0,
  );
  const lastColumnUsed = packing.usedHeights[layout.columnsPerSide * SIDES - 1] ?? 0;
  const shortPx = spilled - (COLUMN_HEIGHT_PX - lastColumnUsed);
  const linePx = layout.fontSize * PIXELS_PER_POINT * SHEET_LINE_HEIGHT;
  return { fits: false, linesShort: Math.max(1, Math.ceil(shortPx / linePx)) };
}

/** A block's value at the build: the need levels it used, and views up to it. */
export function valueAtBuild(
  sheet: Sheet,
  build: SheetBuild,
  block: Block,
  views: ViewEntry[],
): BlockValueAtBuild {
  const need = needOf(build.needs, block.id);
  const { value, unknown, skipped, spike } = valueOf(
    block,
    need,
    views,
    sheet.examDate,
    build.builtAt,
  );
  return { blockId: block.id, value, need, unknown, ...(skipped && { skipped: true }), spike };
}

export interface SwapInput extends PutOnInput {
  views: ViewEntry[];
}

/**
 * The blocks on the sheet whose removal makes room for `blockId`, checked with
 * the real packer, lowest value first. Values are the build's own: views up to
 * the build and the need levels it used, so nothing since shifts them.
 */
export function swapOptions(input: SwapInput): BlockValueAtBuild[] {
  const { sheet, build, blocks, views, blockId, blockHeights, headingHeight, layout } = input;
  const onSheet = new Set(onSheetIds(build));
  const fitsWithout = (out: Block) =>
    fitsOnSheet(
      blocks.filter((block) => block.id === blockId || (onSheet.has(block.id) && block !== out)),
      sheet,
      blockHeights,
      headingHeight,
      layout,
    );
  return blocks
    .filter((block) => onSheet.has(block.id) && fitsWithout(block))
    .map((block) => valueAtBuild(sheet, build, block, views))
    .sort((a, b) => a.value - b.value);
}
