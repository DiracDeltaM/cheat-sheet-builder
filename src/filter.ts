import type { Block, BlockKind } from "./block";
import { stems } from "./stem";
import { tagKey } from "./tags";

export interface BlockFilter {
  /**
   * Words to look for in the title, body and tags. Every word must appear somewhere, as typed
   * (so partial words work) or in another form ("rings" finds "ring"); case is ignored.
   */
  text: string;
  /** Only blocks of this kind, or null for any kind. */
  kind: BlockKind | null;
  /** Only blocks with this tag in any form ("rings" also matches "Ring"), or null for any. */
  tag: string | null;
  /** Only blocks marked as tripping the student up. */
  trippedUpOnly: boolean;
}

export const EMPTY_FILTER: BlockFilter = { text: "", kind: null, tag: null, trippedUpOnly: false };

/** Returns the blocks that pass every part of the filter, in their original order. */
export function filterBlocks(blocks: Block[], filter: BlockFilter): Block[] {
  const words = filter.text.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const filterTagKey = filter.tag === null ? null : tagKey(filter.tag);
  return blocks.filter((block) => {
    const searchableText = [block.title, block.body, ...block.tags].join(" ").toLowerCase();
    const textStems = new Set(stems(searchableText));
    const matchesText = words.every((word) => {
      if (searchableText.includes(word)) return true;
      const wordStems = stems(word);
      return wordStems.length > 0 && wordStems.every((stem) => textStems.has(stem));
    });
    const matchesKind = filter.kind === null || block.kind === filter.kind;
    const matchesTag =
      filterTagKey === null || block.tags.some((tag) => tagKey(tag) === filterTagKey);
    const matchesTrippedUp = !filter.trippedUpOnly || block.trippedUp;
    return matchesKind && matchesText && matchesTag && matchesTrippedUp;
  });
}
