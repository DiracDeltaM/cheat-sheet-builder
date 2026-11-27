import { useEffect, useState } from "react";
import type { Block } from "./block";
import { measureBlocks } from "./measureBlocks";
import { buildLayout, putOnFit, type PutOnFit } from "./sheetBuild";
import { offSheet, onSheetIds, type Sheet } from "./sheets";

interface Checked {
  sheet: Sheet;
  blocks: Block[];
  fits: Map<string, PutOnFit>;
}

/**
 * Whether each block off the open sheet fits on it now, for the cut list's Put
 * on sheet buttons. Checked again after every change to the sheet or the blocks;
 * until a check is done, a block's answer is undefined.
 */
export function usePutOnFits(
  sheet: Sheet | null,
  blocks: Block[],
  active: boolean,
): (blockId: string) => PutOnFit | undefined {
  const [checked, setChecked] = useState<Checked | null>(null);

  useEffect(() => {
    const build = sheet?.build;
    if (!active || sheet == null || build == null) return;
    // Measuring draws the blocks off-screen, so it waits until the change itself is drawn, as Build does.
    const timer = setTimeout(() => {
      const offIds = offSheet(build)
        .filter((entry) => entry.reason !== "too tall")
        .map((entry) => entry.blockId);
      const measured = new Set([...onSheetIds(build), ...offIds]);
      const layout = buildLayout(sheet);
      const { blockHeights, headingHeight } = measureBlocks(
        blocks.filter((block) => measured.has(block.id)),
        layout,
      );
      const fits = new Map(
        offIds.map((blockId) => [
          blockId,
          putOnFit({ sheet, build, blocks, blockId, blockHeights, headingHeight, layout }),
        ]),
      );
      setChecked({ sheet, blocks, fits });
    }, 0);
    return () => clearTimeout(timer);
  }, [sheet, blocks, active]);

  return (blockId) =>
    checked?.sheet === sheet && checked.blocks === blocks ? checked.fits.get(blockId) : undefined;
}
