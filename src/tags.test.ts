import { describe, expect, it } from "vitest";
import type { Block } from "./block";
import { libraryTags, suggestTags, tagKey } from "./tags";

function block(id: string, tags: string[]): Block {
  return {
    id,
    title: "",
    body: "",
    kind: "other",
    tags,
    trippedUp: false,
    createdAt: 0,
    updatedAt: 0,
  };
}

describe("tagKey", () => {
  it("treats case, plurals and stray spaces as the same tag", () => {
    expect(tagKey("Rings")).toBe(tagKey("ring"));
    expect(tagKey(" rings ")).toBe(tagKey("ring"));
  });

  it("keeps different tags apart", () => {
    expect(tagKey("unit 3")).not.toBe(tagKey("unit 1"));
    expect(tagKey("rings")).not.toBe(tagKey("groups"));
  });
});

describe("libraryTags", () => {
  it("lists each tag once, in its most-used spelling, sorted", () => {
    const blocks = [
      block("a", ["rings", "induction"]),
      block("b", ["Ring"]),
      block("c", ["rings"]),
    ];
    expect(libraryTags(blocks)).toEqual(["induction", "rings"]);
  });

  it("is empty for an untagged library", () => {
    expect(libraryTags([block("a", [])])).toEqual([]);
  });
});

describe("suggestTags", () => {
  const known = ["commutative", "groups", "induction", "rings", "unit 3"];

  it("offers tags containing what has been typed", () => {
    expect(suggestTags("rin", known, [])).toEqual(["rings"]);
    expect(suggestTags("UNI", known, [])).toEqual(["unit 3"]);
  });

  it("offers other forms of the typed word", () => {
    expect(suggestTags("commutativity", known, [])).toEqual(["commutative"]);
  });

  it("leaves out tags the block already has, in any form", () => {
    expect(suggestTags("r", known, ["Ring"])).not.toContain("rings");
  });

  it("offers nothing for an empty tag or an exact match", () => {
    expect(suggestTags("  ", known, [])).toEqual([]);
    expect(suggestTags("rings", known, [])).toEqual([]);
  });
});
