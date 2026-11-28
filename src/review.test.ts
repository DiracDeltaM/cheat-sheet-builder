import { describe, expect, it } from "vitest";
import type { Block } from "./block";
import { dueForReview, isReviewAfterDays } from "./review";
import { sightingEntry, type ViewEntry } from "./viewLog";

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date(2026, 10, 27, 12).getTime();

function block(id: string): Block {
  return {
    id,
    title: id,
    body: "",
    kind: "theorem",
    tags: [],
    trippedUp: false,
    createdAt: 0,
    updatedAt: 0,
  };
}

/** A view of the block that closed `daysAgo` days before now. */
function openedDaysAgo(blockId: string, daysAgo: number, created = false): ViewEntry {
  const closedAt = NOW - daysAgo * DAY;
  return {
    blockId,
    openedAt: closedAt - 30_000,
    closedAt,
    visibleMs: 30_000,
    activeMs: 30_000,
    created,
    lengthBefore: 100,
    editDistance: 0,
    changed: [],
  };
}

const ids = (blocks: Block[]) => blocks.map((b) => b.id);

describe("dueForReview", () => {
  const blocks = ["recent", "old", "never", "written"].map(block);
  const views = [
    openedDaysAgo("recent", 2),
    openedDaysAgo("old", 9),
    openedDaysAgo("old", 8),
    openedDaysAgo("written", 2, true),
  ];

  it("lists blocks not opened within the days, and blocks never opened, in order", () => {
    expect(ids(dueForReview(blocks, views, 7, NOW))).toEqual(["old", "never"]);
    expect(ids(dueForReview(blocks, views, 1, NOW))).toEqual(["recent", "old", "never", "written"]);
  });

  it("counts writing a block as opening it", () => {
    expect(ids(dueForReview(blocks, views, 3, NOW))).not.toContain("written");
  });

  it("keeps a block due when it was only seen in the review list", () => {
    const seen = sightingEntry("never", NOW - 60_000, NOW - 59_000);
    expect(ids(dueForReview(blocks, [...views, seen], 7, NOW))).toContain("never");
  });

  it("takes a block off the list once it is opened", () => {
    expect(ids(dueForReview(blocks, [...views, openedDaysAgo("old", 0)], 7, NOW))).toEqual([
      "never",
    ]);
  });
});

describe("isReviewAfterDays", () => {
  it("accepts whole days from 1 to 365 only", () => {
    expect([1, 7, 365].every(isReviewAfterDays)).toBe(true);
    expect([0, -3, 2.5, 366, Number.NaN, "7", null].some(isReviewAfterDays)).toBe(false);
  });
});
