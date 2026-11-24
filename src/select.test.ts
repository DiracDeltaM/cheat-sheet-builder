import { describe, expect, it } from "vitest";
import type { Block } from "./block";
import {
  bestSubset,
  greedySelect,
  selectBlocks,
  selectTier,
  type Candidate,
  type SelectOptions,
} from "./select";
import { randomInstance, seededRandom } from "./selectionInstances";

function candidate(id: string, height: number, value: number, trippedUp = false): Candidate {
  const block: Block = {
    id,
    title: id,
    body: "",
    kind: "theorem",
    tags: [],
    trippedUp,
    createdAt: 0,
    updatedAt: 0,
  };
  return { block, value, height };
}

/** A sheet that is one column of `capacity`, with no headings: the textbook knapsack. */
function oneColumn(candidates: Candidate[], capacity: number): SelectOptions {
  const heights = new Map(candidates.map((c) => [c.block.id, c.height]));
  return {
    fits: (blocks) =>
      blocks.reduce((sum, block) => sum + (heights.get(block.id) ?? 0), 0) <= capacity,
    headingOf: () => null,
    headingHeight: 0,
    capacity,
  };
}

const ids = (candidates: Candidate[]) => candidates.map((c) => c.block.id).sort();

describe("greedy and local search", () => {
  // Madhav's A-versus-B+C case: greedy takes A by ratio and has no room for B and C.
  const a = candidate("A", 6, 10);
  const b = candidate("B", 5, 8);
  const c = candidate("C", 5, 8);
  const options = oneColumn([a, b, c], 10);

  it("shows the greedy trap: A alone, worth 10", () => {
    expect(ids(greedySelect([a, b, c], [], options))).toEqual(["A"]);
  });

  it("escapes it with a one-for-two swap: B and C, worth 16", () => {
    expect(ids(selectTier([a, b, c], [], options))).toEqual(["B", "C"]);
  });

  it("also swaps two chosen blocks for one taller, more valuable block", () => {
    const short1 = candidate("s1", 4, 3);
    const short2 = candidate("s2", 4, 3);
    const tall = candidate("T", 9, 6.5);
    const swapOptions = oneColumn([short1, short2, tall], 9);
    expect(ids(greedySelect([short1, short2, tall], [], swapOptions))).toEqual(["s1", "s2"]);
    expect(ids(selectTier([short1, short2, tall], [], swapOptions))).toEqual(["T"]);
  });
});

describe("make-room moves", () => {
  // Three short blocks fill the column; one tall block is worth more than all three,
  // but swapping it in means removing three at once, beyond a two-for-one swap.
  const shorts = [candidate("s1", 3, 1.2), candidate("s2", 3, 1.2), candidate("s3", 3, 1.2)];
  const tall = candidate("T", 10, 3.9);
  const all = [...shorts, tall];

  it("are needed: local search alone keeps the three short blocks", () => {
    expect(ids(selectTier(all, [], { ...oneColumn(all, 10), makeRoom: false }))).toEqual([
      "s1",
      "s2",
      "s3",
    ]);
  });

  it("remove as many blocks as it takes for a more valuable one, and are on by default", () => {
    expect(ids(selectTier(all, [], oneColumn(all, 10)))).toEqual(["T"]);
  });

  it("never remove a fixed block", () => {
    const fixed = [candidate("fixed", 3, 0.1)];
    const options = oneColumn([...fixed, ...all], 13);
    const chosen = selectTier(all, fixed, options);
    expect(ids(chosen)).toEqual(["T"]);
    expect(options.fits([...fixed, ...chosen].map((c) => c.block))).toBe(true);
  });
});

describe("selectBlocks", () => {
  it("chooses flagged blocks first, even when unflagged ones are worth more", () => {
    const flagged = candidate("flag", 6, 1, true);
    const valuable = candidate("big", 6, 9);
    const selection = selectBlocks([flagged, valuable], oneColumn([flagged, valuable], 10));
    expect(selection.chosen).toEqual(["flag"]);
    expect(selection.cut).toEqual([{ blockId: "big", reason: "lower value" }]);
  });

  it("cuts flagged blocks by value when the flagged ones alone don't fit", () => {
    const keep = candidate("keep", 6, 5, true);
    const drop = candidate("drop", 6, 2, true);
    const selection = selectBlocks([keep, drop], oneColumn([keep, drop], 10));
    expect(selection.chosen).toEqual(["keep"]);
    expect(selection.cut).toEqual([{ blockId: "drop", reason: "flagged overflow" }]);
  });

  it("cuts a block that can't fit even alone, and says so", () => {
    const giant = candidate("giant", 50, 100);
    const small = candidate("small", 3, 1);
    const selection = selectBlocks([giant, small], oneColumn([giant, small], 10));
    expect(selection.chosen).toEqual(["small"]);
    expect(selection.cut).toEqual([{ blockId: "giant", reason: "too tall" }]);
  });

  it("keeps every invariant on random libraries packed by the real packer", () => {
    const random = seededRandom(124);
    for (let round = 0; round < 60; round++) {
      const instance = randomInstance(random, 4 + Math.floor(random() * 11));
      const selection = selectBlocks(instance.candidates, instance.options);
      const chosen = new Set(selection.chosen);
      const chosenBlocks = instance.library.filter((block) => chosen.has(block.id));
      // The chosen blocks fit on the sheet.
      expect(instance.options.fits(chosenBlocks)).toBe(true);
      // Every block is chosen or cut, never both, and every cut has a reason.
      const cutIds = selection.cut.map((entry) => entry.blockId);
      expect([...selection.chosen, ...cutIds].sort()).toEqual(ids(instance.candidates));
      expect(cutIds.some((id) => chosen.has(id))).toBe(false);
      // Nothing cut could have been added as it stands.
      for (const blockId of cutIds) {
        const block = instance.library.find((b) => b.id === blockId)!;
        expect(instance.options.fits([...chosenBlocks, block])).toBe(false);
      }
    }
  });
});

describe("bestSubset", () => {
  it("finds the best choice in the A-versus-B+C case", () => {
    const a = candidate("A", 6, 10);
    const b = candidate("B", 5, 8);
    const c = candidate("C", 5, 8);
    expect(ids(bestSubset([a, b, c], oneColumn([a, b, c], 10).fits))).toEqual(["B", "C"]);
  });

  it("is never beaten by the selection on random libraries", () => {
    const random = seededRandom(7);
    for (let round = 0; round < 30; round++) {
      const instance = randomInstance(random, 4 + Math.floor(random() * 7));
      const best = bestSubset(instance.candidates, instance.options.fits);
      const selected = selectTier(instance.candidates, [], instance.options);
      const sum = (cs: Candidate[]) => cs.reduce((s, c) => s + c.value, 0);
      expect(sum(selected)).toBeLessThanOrEqual(sum(best) + 1e-9);
    }
  });
});
