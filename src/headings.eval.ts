/**
 * How often `dominantTag` picks the heading a person would choose.
 *
 * Unlike the tests, a failure here is a finding, not a bug: each case is a
 * block whose expected heading was chosen by hand, and every miss shows where
 * the grouping rule and a reader disagree. Run with `npm run eval`; the
 * passed / total count is the agreement rate. `npm test` does not run this file.
 */
import { describe, expect, it } from "vitest";
import headingChoicesText from "../samples/math314-headings.json?raw";
import taggedLibraryText from "../samples/math314-tagged.json?raw";
import type { Block } from "./block";
import { dominantTag } from "./group";
import { parseLibrary } from "./storage";
import { tagKey, withPreferredTags } from "./tags";

interface HeadingCase {
  /** What the case shows, used as the test's name. */
  name: string;
  /** The library the block lives in, including the block itself. */
  library: Block[];
  /** The id of the block being grouped. */
  blockId: string;
  /** The heading a person would put it under, chosen by hand; null if none fits and it should stay ungrouped. */
  expected: string | null;
}

function block(id: string, title: string, tags: string[]): Block {
  return {
    id,
    title,
    body: "",
    kind: "other",
    tags,
    trippedUp: false,
    createdAt: 0,
    updatedAt: 0,
  };
}

const cases: HeadingCase[] = [
  {
    // Known problem from PLAN.md: a rare non-topic tag wins outright.
    name: "a homework tag does not beat the topic",
    library: [
      block("q", "Quotient by an ideal is a ring", ["ideals", "hw5"]),
      block("a", "Definition of an ideal", ["ideals"]),
      block("b", "Principal ideals", ["ideals"]),
      block("c", "Problem 3", ["hw5"]),
    ],
    blockId: "q",
    expected: "ideals",
  },
];

/**
 * Madhav's own choices (2026-11-12) for every block with more than one tag in his tagged
 * sample library: block id to the heading he would put it under, or null where he found no
 * good heading and would leave the block ungrouped. The library gets the same
 * tag merging the sheet applies, so these cases see what the sheet sees.
 */
const sampleLibrary = withPreferredTags(parseLibrary(taggedLibraryText).blocks);
const sampleChoices = JSON.parse(headingChoicesText) as Record<string, string | null>;

for (const [blockId, expected] of Object.entries(sampleChoices)) {
  const target = sampleLibrary.find((candidate) => candidate.id === blockId);
  if (!target) throw new Error(`No block with id ${blockId} in the tagged sample library`);
  cases.push({
    name: `Math 314 samples: "${target.title}" [${target.tags.join(", ")}] ${describeChoice(target, expected)}`,
    library: sampleLibrary,
    blockId,
    expected,
  });
}

function describeChoice(target: Block, expected: string | null): string {
  if (expected === null) return "has no good heading and stays ungrouped";
  const isOneOfItsTags = target.tags.some((tag) => tagKey(tag) === tagKey(expected));
  return `goes under ${expected}${isOneOfItsTags ? "" : ", which is not one of its tags"}`;
}

describe("headings agree with a person's choice", () => {
  it.each(cases)("$name", ({ library, blockId, expected }) => {
    const target = library.find((candidate) => candidate.id === blockId);
    if (!target) throw new Error(`No block with id ${blockId} in this case's library`);
    const heading = dominantTag(target, library);
    // Compared by tagKey, so a different spelling of the same tag still agrees.
    expect(heading === null ? null : tagKey(heading)).toBe(
      expected === null ? null : tagKey(expected),
    );
  });
});
