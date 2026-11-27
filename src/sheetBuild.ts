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
import { packColumns } from "./pack";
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

/**
 * Whether these blocks fit on both sides at this layout, grouped under the
 * sheet's headings and packed by the real packer. `blocks` must be in the pool's
 * order, as the sheet draws them.
 */
function fitsOnSheet(
  blocks: Block[],
  sheet: Sheet,
  blockHeights: Map<string, number>,
  headingHeight: number,
  layout: SheetLayout,
): boolean {
  const groups = groupByTag(blocks, sheet.headingOverrides);
  const heightOf = (block: Block) => blockHeights.get(block.id) ?? 0;
  const columnCount = layout.columnsPerSide * SIDES;
  return (
    packColumns(groups, heightOf, headingHeight, COLUMN_HEIGHT_PX, columnCount).overflow.length ===
    0
  );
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
        spike: value?.spike ?? 0,
      };
    }),
  };
}

export interface SwapInput {
  sheet: Sheet;
  build: SheetBuild;
  /** Every block, in the pool's order; blocks deleted since the build are simply absent. */
  blocks: Block[];
  views: ViewEntry[];
  /** The block to put on the sheet. */
  swapIn: string;
  /** Heights now, at the sheet's current layout, since the sheet shows the current text. */
  blockHeights: Map<string, number>;
  headingHeight: number;
  layout: SheetLayout;
}

/**
 * The blocks on the sheet whose removal makes room for `swapIn`, checked with
 * the real packer, lowest value first. Values are the build's own: views up to
 * the build and the need levels it used, so nothing since shifts them.
 */
export function swapOptions(input: SwapInput): BlockValueAtBuild[] {
  const { sheet, build, blocks, views, swapIn, blockHeights, headingHeight, layout } = input;
  const onSheet = new Set(onSheetIds(build));
  const fitsWithout = (out: Block) =>
    fitsOnSheet(
      blocks.filter((block) => block.id === swapIn || (onSheet.has(block.id) && block !== out)),
      sheet,
      blockHeights,
      headingHeight,
      layout,
    );
  return blocks
    .filter((block) => onSheet.has(block.id) && fitsWithout(block))
    .map((block): BlockValueAtBuild => {
      const need = needOf(build.needs, block.id);
      const { value, unknown, spike } = valueOf(block, need, views, sheet.examDate, build.builtAt);
      return { blockId: block.id, value, need, unknown, spike };
    })
    .sort((a, b) => a.value - b.value);
}
