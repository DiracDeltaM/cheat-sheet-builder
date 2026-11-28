import type { Block } from "./block";
import type { ViewEntry } from "./viewLog";

/** "A while" for the review nudge, until the user sets it for a library. */
export const DEFAULT_REVIEW_AFTER_DAYS = 7;
export const MIN_REVIEW_AFTER_DAYS = 1;
export const MAX_REVIEW_AFTER_DAYS = 365;

const DAY_MS = 24 * 60 * 60 * 1000;

/** True if `days` can be used as a library's review setting: a whole number of days in range. */
export function isReviewAfterDays(days: unknown): days is number {
  return (
    typeof days === "number" &&
    Number.isInteger(days) &&
    days >= MIN_REVIEW_AFTER_DAYS &&
    days <= MAX_REVIEW_AFTER_DAYS
  );
}

/**
 * The blocks not opened in the last `days` days, in the order given. A block
 * never opened is always due. Writing a block counts as opening it; being seen
 * in the review list doesn't, so a block stays due until it is opened.
 */
export function dueForReview(
  blocks: Block[],
  views: ViewEntry[],
  days: number,
  now: number,
): Block[] {
  const lastOpened = new Map<string, number>();
  for (const view of views) {
    if (view.seenInReview) continue;
    lastOpened.set(view.blockId, Math.max(lastOpened.get(view.blockId) ?? 0, view.closedAt));
  }
  const cutoff = now - days * DAY_MS;
  return blocks.filter((block) => (lastOpened.get(block.id) ?? -Infinity) < cutoff);
}
