import { describe, expect, it } from "vitest";
import type { Block } from "./block";
import type { TagGroup } from "./group";
import { packColumns, type ColumnEntry } from "./pack";

function block(id: string, height: number): Block {
  // The height is kept in the title so the test can look it up.
  return {
    id,
    title: String(height),
    body: "",
    kind: "other",
    tags: [],
    trippedUp: false,
    createdAt: 0,
    updatedAt: 0,
  };
}

const heightOf = (b: Block) => Number(b.title);
const HEADING = 1;

/** Columns as short strings, e.g. ["#rings", "a", "b"], so expectations stay readable. */
function describeColumns(columns: ColumnEntry[][]): string[][] {
  return columns.map((column) =>
    column.map((entry) => (entry.kind === "heading" ? `#${entry.tag}` : entry.block.id)),
  );
}

describe("packColumns", () => {
  it("fills columns in order and repeats the heading when a group continues", () => {
    const groups: TagGroup[] = [{ tag: "rings", blocks: [block("a", 4), block("b", 4)] }];
    const packing = packColumns(groups, heightOf, HEADING, 6, 2);
    expect(describeColumns(packing.columns)).toEqual([
      ["#rings", "a"],
      ["#rings", "b"],
    ]);
    expect(packing.usedHeights).toEqual([5, 5]);
    expect(packing.overflow).toEqual([]);
  });

  it("moves a block that fits alone but not with its heading, so no heading is orphaned", () => {
    const groups: TagGroup[] = [
      { tag: "rings", blocks: [block("a", 4)] },
      { tag: "groups", blocks: [block("b", 1)] },
    ];
    // 1 + 4 = 5 used; "groups" needs 1 + 1 = 2 more, which would make 7 > 6.
    const packing = packColumns(groups, heightOf, HEADING, 6, 2);
    expect(describeColumns(packing.columns)).toEqual([
      ["#rings", "a"],
      ["#groups", "b"],
    ]);
  });

  it("sends everything after the last full column to overflow, even small blocks", () => {
    const small = block("small", 1);
    const groups: TagGroup[] = [{ tag: null, blocks: [block("a", 5), block("b", 5), small] }];
    const packing = packColumns(groups, heightOf, HEADING, 6, 1);
    expect(packing.overflow.map((entry) => [entry.block.id, entry.reason])).toEqual([
      ["b", "no room left"],
      ["small", "no room left"],
    ]);
  });

  it("skips a block taller than a column without ending the packing", () => {
    const groups: TagGroup[] = [{ tag: "proofs", blocks: [block("huge", 20), block("a", 2)] }];
    const packing = packColumns(groups, heightOf, HEADING, 6, 2);
    expect(describeColumns(packing.columns)).toEqual([["#proofs", "a"]]);
    expect(packing.overflow).toEqual([
      { block: groups[0].blocks[0], reason: "taller than a column" },
    ]);
  });
});
