import type { Block } from "./block";
import { stems } from "./stem";

/** The form tags are compared in, so "Rings", "rings" and "ring" count as one tag. */
export function tagKey(tag: string): string {
  const tagStems = stems(tag);
  return tagStems.length > 0 ? tagStems.join(" ") : tag.trim().toLowerCase();
}

/**
 * For each tag in the library (by `tagKey`), the spelling used on the most
 * blocks, or the alphabetically first on a tie.
 */
function preferredSpellings(blocks: Block[]): Map<string, string> {
  const spellingCounts = new Map<string, Map<string, number>>();
  for (const block of blocks) {
    for (const tag of new Set(block.tags)) {
      const key = tagKey(tag);
      const counts = spellingCounts.get(key) ?? new Map<string, number>();
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
      spellingCounts.set(key, counts);
    }
  }
  const preferred = new Map<string, string>();
  for (const [key, counts] of spellingCounts) {
    const [[mostUsed]] = [...counts].sort(
      ([spellingA, countA], [spellingB, countB]) =>
        countB - countA || spellingA.localeCompare(spellingB),
    );
    preferred.set(key, mostUsed);
  }
  return preferred;
}

/** Every distinct tag in the library, once, in its preferred spelling, sorted. */
export function libraryTags(blocks: Block[]): string[] {
  return [...preferredSpellings(blocks).values()].sort((a, b) => a.localeCompare(b));
}

/**
 * Copies of the blocks with every tag in its preferred spelling, so tags that
 * mean the same thing are equal strings. The saved blocks are left as typed.
 */
export function withPreferredTags(blocks: Block[]): Block[] {
  const preferred = preferredSpellings(blocks);
  return blocks.map((block) => ({
    ...block,
    tags: [...new Set(block.tags.map((tag) => preferred.get(tagKey(tag)) ?? tag))],
  }));
}

/**
 * Existing tags to offer while `partial` is being typed as a tag: tags that
 * contain it, or another form of it ("commutativity" offers "commutative").
 * Leaves out tags already chosen for the block and an exact match of what was typed.
 */
export function suggestTags(
  partial: string,
  knownTags: string[],
  alreadyChosen: string[],
  limit = 6,
): string[] {
  const typed = partial.trim();
  if (typed === "") return [];
  const typedKey = tagKey(typed);
  const chosenKeys = new Set(alreadyChosen.map(tagKey));
  return knownTags
    .filter(
      (tag) =>
        tag !== typed &&
        !chosenKeys.has(tagKey(tag)) &&
        (tag.toLowerCase().includes(typed.toLowerCase()) || tagKey(tag).startsWith(typedKey)),
    )
    .slice(0, limit);
}
