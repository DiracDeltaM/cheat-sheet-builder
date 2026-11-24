import { describe, expect, it } from "vitest";
import type { Block } from "./block";
import { dominantTag, groupByTag } from "./group";

function block(id: string, tags: string[], fields: Partial<Block> = {}): Block {
  return {
    id,
    title: "",
    body: "",
    kind: "other",
    tags,
    trippedUp: false,
    createdAt: 0,
    updatedAt: 0,
    ...fields,
  };
}

describe("dominantTag", () => {
  it("returns null for an untagged block", () => {
    const untagged = block("u", []);
    expect(dominantTag(untagged, [untagged])).toBeNull();
  });

  it("picks the tag shared by the fewest blocks", () => {
    const quotient = block("q", ["ideals", "hw5"]);
    const library = [quotient, block("a", ["ideals"]), block("b", ["ideals"]), block("c", ["hw5"])];
    expect(dominantTag(quotient, library)).toBe("hw5");
  });

  it("breaks a tie with the tag that stays within the block's own tags", () => {
    // rings and ideals are each on 3 other blocks; algebra is on 4, so it is out at step 1.
    // ideals appears beside algebra twice and quotients once: 2/3 inside.
    // rings appears beside unit 3, fields and algebra: 1/3 inside.
    const target = block("t", ["rings", "ideals", "algebra"]);
    const library = [
      target,
      block("a", ["rings", "unit 3"]),
      block("c", ["rings", "fields"]),
      block("d", ["rings", "algebra"]),
      block("e", ["ideals", "algebra"]),
      block("f", ["ideals", "algebra"]),
      block("g", ["ideals", "quotients"]),
      block("h", ["algebra", "fields"]),
    ];
    expect(dominantTag(target, library)).toBe("ideals");
  });

  it("then prefers a tag whose word appears in the text, ignoring plurals", () => {
    const target = block("t", ["rings", "ideals"], { title: "Ideal test" });
    expect(dominantTag(target, [target])).toBe("ideals");
  });

  it("finally falls back to the first-listed tag", () => {
    const target = block("t", ["rings", "ideals"], { title: "Something else" });
    expect(dominantTag(target, [target])).toBe("rings");
  });
});

describe("groupByTag", () => {
  it("orders groups and blocks oldest first, with untagged blocks last", () => {
    const newestInduction = block("i2", ["induction"], { createdAt: 4 });
    const untagged = block("u", [], { createdAt: 1 });
    const ring = block("r", ["rings"], { createdAt: 3 });
    const oldestInduction = block("i1", ["induction"], { createdAt: 2 });

    const groups = groupByTag([newestInduction, untagged, ring, oldestInduction]);

    expect(groups.map((group) => group.tag)).toEqual(["induction", "rings", null]);
    expect(groups[0].blocks.map((b) => b.id)).toEqual(["i1", "i2"]);
  });

  it("merges forms of a tag into one group under the most-used spelling", () => {
    const groups = groupByTag([
      block("a", ["rings"], { createdAt: 1 }),
      block("b", ["Ring"], { createdAt: 2 }),
      block("c", ["rings"], { createdAt: 3 }),
    ]);
    expect(groups.map((group) => group.tag)).toEqual(["rings"]);
    expect(groups[0].blocks.map((b) => b.id)).toEqual(["a", "b", "c"]);
  });

  it("returns no groups for an empty library", () => {
    expect(groupByTag([])).toEqual([]);
  });

  describe("with heading overrides", () => {
    // From Madhav's sample library: the rule can't give either of these the heading he wants.
    const limits = block("limits", ["Big O Notation", "Complexity"], { createdAt: 1 });
    const bigO = block("bigO", ["Complexity", "Functions"], { createdAt: 2 });
    const congruence = block("congruence", ["number theory"], { createdAt: 3 });
    const untagged = block("untagged", [], { createdAt: 4 });
    const library = [limits, bigO, congruence, untagged];

    function headings(overrides: Parameters<typeof groupByTag>[1]) {
      return groupByTag(library, overrides).map(
        (group) => `${group.tag}: ${group.blocks.map((b) => b.id).join(" ")}`,
      );
    }

    it("puts a block under the heading chosen for it, even one that isn't among its tags", () => {
      expect(headings({ bigO: "Big O Notation" })).toEqual([
        "Big O Notation: limits bigO",
        "number theory: congruence",
        "null: untagged",
      ]);
    });

    it("joins an existing heading when the chosen one is only spelled differently", () => {
      expect(headings({ bigO: "big o notations" })[0]).toBe("Big O Notation: limits bigO");
    });

    it("starts a new heading for one no block is tagged with", () => {
      expect(headings({ congruence: "Modular arithmetic" })).toContain(
        "Modular arithmetic: congruence",
      );
    });

    it("keeps two typed spellings of a new heading in one group", () => {
      const both = { congruence: "Modular arithmetic", untagged: "modular Arithmetic" };
      expect(headings(both)).toContain("Modular arithmetic: congruence untagged");
    });

    it("puts a block given no heading at the end, with the untagged blocks", () => {
      expect(headings({ congruence: null }).at(-1)).toBe("null: congruence untagged");
    });

    it("ignores an override for a block that is no longer in the library", () => {
      expect(headings({ deleted: "Anything" })).toEqual(headings({}));
    });
  });
});
