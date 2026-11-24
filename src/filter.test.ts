import { describe, expect, it } from "vitest";
import type { Block } from "./block";
import { EMPTY_FILTER, filterBlocks } from "./filter";

function block(id: string, fields: Partial<Block> = {}): Block {
  return {
    id,
    title: "",
    body: "",
    kind: "other",
    tags: [],
    trippedUp: false,
    createdAt: 0,
    updatedAt: 0,
    ...fields,
  };
}

const wellOrdering = block("wo", {
  title: "Well-ordering principle",
  body: "Every nonempty subset of $\\mathbb{N}$ has a least element.",
  kind: "theorem",
  tags: ["induction", "unit 1"],
});
const strongInduction = block("si", {
  title: "Strong induction",
  body: "Assume $P(k)$ for all $k < n$ and prove $P(n)$.",
  kind: "technique",
  tags: ["induction"],
  trippedUp: true,
});
const countable = block("ct", {
  title: "Countable set",
  body: "A set $S$ is countable if there is an injection $f: S \\to \\mathbb{N}$.",
  kind: "definition",
  tags: ["cardinality", "unit 3"],
});
const library = [wellOrdering, strongInduction, countable];

const ids = (blocks: Block[]) => blocks.map((b) => b.id);

describe("filterBlocks", () => {
  it("returns every block, in order, for an empty filter", () => {
    expect(ids(filterBlocks(library, EMPTY_FILTER))).toEqual(["wo", "si", "ct"]);
  });

  it("finds a word in the title, ignoring case", () => {
    expect(ids(filterBlocks(library, { ...EMPTY_FILTER, text: "COUNTABLE" }))).toEqual(["ct"]);
  });

  it("finds a word in the body", () => {
    expect(ids(filterBlocks(library, { ...EMPTY_FILTER, text: "injection" }))).toEqual(["ct"]);
  });

  it("finds a word in the tags", () => {
    expect(ids(filterBlocks(library, { ...EMPTY_FILTER, text: "cardinality" }))).toEqual(["ct"]);
  });

  it("requires every word, but each may be in a different field", () => {
    // "least" is only in well-ordering's body; "induction" is in its tags.
    expect(ids(filterBlocks(library, { ...EMPTY_FILTER, text: "least induction" }))).toEqual([
      "wo",
    ]);
  });

  it("ignores extra spaces around and between words", () => {
    expect(ids(filterBlocks(library, { ...EMPTY_FILTER, text: "  strong   induction " }))).toEqual([
      "si",
    ]);
  });

  it("filters by kind", () => {
    expect(ids(filterBlocks(library, { ...EMPTY_FILTER, kind: "definition" }))).toEqual(["ct"]);
  });

  it("filters by tag", () => {
    expect(ids(filterBlocks(library, { ...EMPTY_FILTER, tag: "induction" }))).toEqual(["wo", "si"]);
    expect(ids(filterBlocks(library, { ...EMPTY_FILTER, tag: "unit" }))).toEqual([]);
  });

  it("matches a tag in any form or case", () => {
    const ring = block("r", { tags: ["Ring"] });
    expect(ids(filterBlocks([ring], { ...EMPTY_FILTER, tag: "rings" }))).toEqual(["r"]);
  });

  it("finds other forms of a searched word", () => {
    const abelian = block("ab", {
      body: "A group is abelian if it is commutative.",
      tags: ["ring"],
    });
    expect(ids(filterBlocks([abelian], { ...EMPTY_FILTER, text: "commutativity" }))).toEqual([
      "ab",
    ]);
    expect(ids(filterBlocks([abelian], { ...EMPTY_FILTER, text: "rings" }))).toEqual(["ab"]);
  });

  it("still matches partial words while typing", () => {
    expect(ids(filterBlocks(library, { ...EMPTY_FILTER, text: "induc" }))).toEqual(["wo", "si"]);
  });

  it("doesn't let a word with no letters match everything", () => {
    expect(filterBlocks(library, { ...EMPTY_FILTER, text: "∑" })).toEqual([]);
  });

  it("can show only blocks that trip you up", () => {
    expect(ids(filterBlocks(library, { ...EMPTY_FILTER, trippedUpOnly: true }))).toEqual(["si"]);
  });

  it("combines every part of the filter", () => {
    const all = {
      text: "assume",
      kind: "technique" as const,
      tag: "induction",
      trippedUpOnly: true,
    };
    expect(ids(filterBlocks(library, all))).toEqual(["si"]);
    // Each of these differs from `all` in one part, and that part alone rules strong induction out.
    expect(filterBlocks(library, { ...all, text: "injection" })).toEqual([]);
    expect(filterBlocks(library, { ...all, kind: "theorem" })).toEqual([]);
    expect(filterBlocks(library, { ...all, tag: "unit 1" })).toEqual([]);
    expect(filterBlocks([{ ...strongInduction, trippedUp: false }], all)).toEqual([]);
  });
});
