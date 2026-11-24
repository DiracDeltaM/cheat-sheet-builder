import type { Block } from "./block";
import type { HeadingOverride } from "./sheetSettings";
import { stems } from "./stem";
import { libraryTags, tagKey, withPreferredTags } from "./tags";

/** The blocks that appear together under one heading on the sheet. */
export interface TagGroup {
  /** The heading, or null for the group of blocks with no heading (untagged, or set so by the user). */
  tag: string | null;
  blocks: Block[];
}

/**
 * The tag a block is grouped under: its most specific tag. Returns null for an untagged block.
 *
 * 1. The tag shared by the fewest blocks in `allBlocks` wins.
 * 2. On a tie, look at every other block carrying each tied tag and count its
 *    remaining tags as inside (also on this block) or outside. The tag with the
 *    higher fraction inside wins, since it stays within this block's topic.
 *    A tag that never appears beside another tag has no evidence and stays in.
 * 3. If still tied, a tag whose words appear in the block's title or body wins,
 *    since it describes what the block is about. Words are compared by their
 *    Porter stems, so "ideals" matches "ideal".
 * 4. If still tied, the tag listed first on the block wins.
 */
export function dominantTag(block: Block, allBlocks: Block[]): string | null {
  const others = allBlocks.filter((other) => other.id !== block.id);
  const textStems = new Set(stems(`${block.title} ${block.body}`));

  let candidates = [...new Set(block.tags)];
  candidates = keepBest(
    candidates,
    (tag) => -others.filter((other) => other.tags.includes(tag)).length,
  );
  candidates = keepBest(candidates, (tag) => insideFraction(tag, block, others));
  candidates = keepBest(candidates, (tag) => {
    const tagStems = stems(tag);
    return tagStems.length > 0 && tagStems.every((stem) => textStems.has(stem)) ? 1 : 0;
  });
  return candidates[0] ?? null;
}

/**
 * Puts each block under its dominant tag, oldest block first, so the sheet
 * follows the course. Tags that differ only in form ("ring", "Rings") are
 * merged first, under their most-used spelling. Groups appear in the order of
 * their oldest block; the group with no heading (if any) comes last.
 *
 * A block listed in `headingOverrides` goes where the user put it instead: under
 * that heading (an existing tag's spelling if it is one, however it was typed),
 * or in the group with no heading.
 */
export function groupByTag(
  blocks: Block[],
  headingOverrides: Record<string, HeadingOverride> = {},
): TagGroup[] {
  const merged = withPreferredTags(blocks);
  const spellingByKey = new Map(libraryTags(merged).map((tag) => [tagKey(tag), tag]));
  const oldestFirst = [...merged].sort((a, b) => a.createdAt - b.createdAt);
  const blocksByTag = new Map<string | null, Block[]>(); // a Map keeps insertion order
  for (const block of oldestFirst) {
    const override = headingOverrides[block.id];
    let tag: string | null;
    if (override === undefined) {
      tag = dominantTag(block, merged);
    } else if (override === null) {
      tag = null;
    } else {
      // The first spelling seen names the heading, so two typed spellings share one group.
      tag = spellingByKey.get(tagKey(override)) ?? override;
      spellingByKey.set(tagKey(override), tag);
    }
    const group = blocksByTag.get(tag) ?? [];
    group.push(block);
    blocksByTag.set(tag, group);
  }
  const groups = [...blocksByTag].map(([tag, groupBlocks]) => ({ tag, blocks: groupBlocks }));
  return [
    ...groups.filter((group) => group.tag !== null),
    ...groups.filter((group) => group.tag === null),
  ];
}

/**
 * The candidates with the highest score, in their original order. A null score
 * means "no evidence either way", so that candidate is kept.
 */
function keepBest(candidates: string[], score: (tag: string) => number | null): string[] {
  const scores = candidates.map(score);
  const best = Math.max(...scores.filter((value) => value !== null));
  return candidates.filter((_, index) => scores[index] === null || scores[index] === best);
}

/**
 * Of the tags that appear beside `tag` on other blocks, the fraction that are
 * also on `block`. Null if `tag` never appears beside another tag.
 */
function insideFraction(tag: string, block: Block, others: Block[]): number | null {
  let inside = 0;
  let outside = 0;
  for (const other of others) {
    if (!other.tags.includes(tag)) continue;
    for (const otherTag of other.tags) {
      if (otherTag === tag) continue;
      if (block.tags.includes(otherTag)) inside++;
      else outside++;
    }
  }
  return inside + outside === 0 ? null : inside / (inside + outside);
}
