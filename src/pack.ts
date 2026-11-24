import type { Block } from "./block";
import type { TagGroup } from "./group";

/** One thing in a column: a group's heading, or a block. */
export type ColumnEntry = { kind: "heading"; tag: string | null } | { kind: "block"; block: Block };

export interface OverflowEntry {
  block: Block;
  reason: "taller than a column" | "no room left";
}

export interface Packing {
  columns: ColumnEntry[][];
  /** Height used in each column, in the same units as the inputs. */
  usedHeights: number[];
  /** Blocks that didn't fit, in sheet order. */
  overflow: OverflowEntry[];
}

/**
 * Places the groups' blocks into columns strictly in order, never splitting a
 * block. Every column a group appears in starts its stretch with the group's
 * heading, so a heading is never left alone at the bottom of a column. A block
 * that doesn't fit starts the next column; once the last column is full, it and
 * every block after it go to overflow. A block taller than a whole column goes
 * to overflow on its own, without ending the packing.
 */
export function packColumns(
  groups: TagGroup[],
  blockHeight: (block: Block) => number,
  headingHeight: number,
  columnHeight: number,
  columnCount: number,
): Packing {
  const columns: ColumnEntry[][] = [[]];
  const usedHeights = [0];
  const overflow: OverflowEntry[] = [];
  let full = false;

  for (const group of groups) {
    for (const block of group.blocks) {
      const height = blockHeight(block);
      if (height + headingHeight > columnHeight) {
        overflow.push({ block, reason: "taller than a column" });
        continue;
      }
      if (full) {
        overflow.push({ block, reason: "no room left" });
        continue;
      }

      let last = columns.length - 1;
      const needed = height + (hasHeading(columns[last], group.tag) ? 0 : headingHeight);
      if (usedHeights[last] + needed > columnHeight) {
        if (columns.length === columnCount) {
          full = true;
          overflow.push({ block, reason: "no room left" });
          continue;
        }
        columns.push([]);
        usedHeights.push(0);
        last++;
      }

      if (!hasHeading(columns[last], group.tag)) {
        columns[last].push({ kind: "heading", tag: group.tag });
        usedHeights[last] += headingHeight;
      }
      columns[last].push({ kind: "block", block });
      usedHeights[last] += height;
    }
  }
  return { columns, usedHeights, overflow };
}

function hasHeading(column: ColumnEntry[], tag: string | null): boolean {
  return column.some((entry) => entry.kind === "heading" && entry.tag === tag);
}
