/**
 * Random small libraries for checking the selection against the exact best
 * (`src/select.test.ts` and `src/select.eval.ts`). Not used by the app.
 */
import type { Block } from "./block";
import { groupByTag } from "./group";
import { packColumns } from "./pack";
import type { Candidate, SelectOptions } from "./select";

/** A seeded random number generator (mulberry32), so every run sees the same libraries. */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** One generated library and the sheet it must fit on. */
export interface Instance {
  candidates: Candidate[];
  options: SelectOptions;
  /** Blocks in library order, which the packer follows within a group. */
  library: Block[];
  columnHeight: number;
  columnCount: number;
  headingHeight: number;
}

/** The fit test the app uses: group the blocks with the real heading rule, then pack them. */
export function packerFitTest(
  library: Block[],
  heights: Map<string, number>,
  headingHeight: number,
  columnHeight: number,
  columnCount: number,
): (blocks: Block[]) => boolean {
  return (blocks) => {
    const wanted = new Set(blocks.map((block) => block.id));
    const groups = groupByTag(library.filter((block) => wanted.has(block.id)));
    const packing = packColumns(
      groups,
      (block) => heights.get(block.id) ?? 0,
      headingHeight,
      columnHeight,
      columnCount,
    );
    return packing.overflow.length === 0;
  };
}

const TAG_NAMES = ["sets", "groups", "rings", "limits", "induction", "graphs", "primes", "fields"];

/**
 * A library of `size` blocks: each with zero to two tags from a small pool,
 * a height and a value drawn from one of a few shapes (even, skewed with a few
 * tall blocks, or value tied to height), on a sheet holding roughly 30–80% of it.
 */
export function randomInstance(random: () => number, size: number): Instance {
  const between = (low: number, high: number) => low + random() * (high - low);
  const pick = <T>(items: readonly T[]) => items[Math.floor(random() * items.length)];
  const tagCount = 2 + Math.floor(random() * 5);
  const tags = TAG_NAMES.slice(0, tagCount);
  const heightShape = pick(["even", "skewed"] as const);
  const valueShape = pick(["even", "by height", "few high"] as const);
  const headingHeight = 12;

  const library: Block[] = [];
  const heights = new Map<string, number>();
  const values = new Map<string, number>();
  for (let index = 0; index < size; index++) {
    const id = `b${index}`;
    const tagTotal = random() < 0.1 ? 0 : random() < 0.6 ? 1 : 2;
    const blockTags = [...new Set(Array.from({ length: tagTotal }, () => pick(tags)))];
    const height =
      heightShape === "even"
        ? between(20, 80)
        : random() < 0.2
          ? between(90, 160)
          : between(15, 45);
    const value =
      valueShape === "even"
        ? between(0.1, 2)
        : valueShape === "by height"
          ? (height / 60) * between(0.6, 1.4)
          : random() < 0.2
            ? between(2, 4)
            : between(0.1, 0.8);
    library.push({
      id,
      title: `Block ${index}`,
      body: "",
      kind: "theorem",
      tags: blockTags,
      trippedUp: false,
      createdAt: index,
      updatedAt: index,
    });
    heights.set(id, Math.round(height));
    values.set(id, value);
  }

  const totalHeight = [...heights.values()].reduce((sum, height) => sum + height, 0);
  const tallest = Math.max(...heights.values());
  const columnCount = 1 + Math.floor(random() * 3);
  const share = between(0.3, 0.8);
  const columnHeight = Math.round(
    Math.max(tallest + headingHeight, (share * totalHeight) / columnCount),
  );

  const fits = packerFitTest(library, heights, headingHeight, columnHeight, columnCount);
  const headings = new Map(
    groupByTag(library).flatMap((group) => group.blocks.map((block) => [block.id, group.tag])),
  );
  return {
    candidates: library.map((block) => ({
      block,
      value: values.get(block.id) ?? 0,
      height: heights.get(block.id) ?? 0,
    })),
    options: {
      fits,
      headingOf: (block) => headings.get(block.id) ?? null,
      headingHeight,
      capacity: columnHeight * columnCount,
    },
    library,
    columnHeight,
    columnCount,
    headingHeight,
  };
}
