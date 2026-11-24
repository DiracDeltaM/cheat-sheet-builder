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
import { needOf, type ChosenBlocks, type CutEntry, type Sheet } from "./sheets";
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

/**
 * Values every candidate for this sheet and chooses which go on it, packing each
 * possible choice with the real heading rule and packer.
 */
export function chooseBlocks(input: ChooseInput): ChosenBlocks {
  const { sheet, candidates, blockHeights, headingHeight, layout } = input;
  const heightOf = (block: Block) => blockHeights.get(block.id) ?? 0;
  const columnHeight = COLUMN_HEIGHT * PIXELS_PER_INCH;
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
        const groups = groupByTag(chosen, sheet.headingOverrides);
        return (
          packColumns(groups, heightOf, headingHeight, columnHeight, columnCount).overflow
            .length === 0
        );
      },
      headingOf: (block) => headings.get(block.id) ?? null,
      headingHeight,
      capacity: columnHeight * columnCount,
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
