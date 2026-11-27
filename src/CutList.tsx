import { useState } from "react";
import type { Block } from "./block";
import type { CutReason } from "./select";
import type { BlockValueAtBuild, OffSheetEntry } from "./sheets";

const REASONS: Record<CutReason, string> = {
  "lower value": "Worth less for its space than the blocks kept.",
  "flagged overflow":
    'Marked "trips me up", but the flagged blocks alone don\'t fit, and this one is worth less than those kept.',
  "too tall": "Too tall to fit on the sheet even alone.",
};

/** The numbers behind a block's value, so a surprising cut can be traced to its cause. */
function valueParts(entry: BlockValueAtBuild, block: Block): string {
  const views = entry.unknown
    ? "no views counted yet (unknown)"
    : entry.spike === 0
      ? "viewed, no bursts (read as known)"
      : `view bursts ${entry.spike.toFixed(2)}`;
  return `Value ${entry.value.toFixed(2)}: need ${entry.need} · ${views} · ${block.kind}`;
}

const titleOf = (block: Block | undefined) => block?.title || "(untitled)";

interface CutListProps {
  entries: OffSheetEntry[];
  /** Every block, to look up the cut ones; a block deleted since the build is left out. */
  blocks: Block[];
  /** The blocks on the sheet whose removal makes room for this one, lowest value first. */
  swapOptionsFor: (blockId: string) => BlockValueAtBuild[];
  onSwap: (swapIn: string, swapOut: BlockValueAtBuild) => void;
}

/** What is off the sheet and why, with a way to swap a block on by hand. */
export function CutList({ entries, blocks, swapOptionsFor, onSwap }: CutListProps) {
  const [picking, setPicking] = useState<{
    blockId: string;
    options: BlockValueAtBuild[];
  } | null>(null);
  const byId = new Map(blocks.map((block) => [block.id, block]));
  const shown = entries.flatMap((entry) => {
    const block = byId.get(entry.blockId);
    return block ? [{ entry, block }] : [];
  });
  if (shown.length === 0) return null;
  const flaggedCut = shown.filter(({ entry }) => entry.reason === "flagged overflow").length;

  function swap(swapIn: string, swapOut: BlockValueAtBuild) {
    setPicking(null);
    onSwap(swapIn, swapOut);
  }

  return (
    <section className="cut-list" aria-label="Cut from the sheet">
      <h2>Cut ({shown.length}): what didn't make it, and why</h2>
      {flaggedCut > 0 && (
        <p className="banner" role="alert">
          {flaggedCut === 1
            ? 'A "trips me up" block was cut'
            : `${flaggedCut} "trips me up" blocks were cut`}
          : the flagged blocks alone don't fit. Flags set long ago may no longer apply.
        </p>
      )}
      <ul>
        {shown.map(({ entry, block }) => (
          <li key={entry.blockId}>
            <div className="cut-entry">
              <div className="cut-entry-text">
                <span className="block-title">{titleOf(block)}</span>
                <span>
                  {entry.reason === "swapped out"
                    ? `Swapped out by you for "${titleOf(byId.get(entry.swappedFor))}".`
                    : REASONS[entry.reason]}
                </span>
                {entry.reason !== "too tall" && (
                  <span className="hint">{valueParts(entry, block)}</span>
                )}
              </div>
              {entry.reason !== "too tall" && picking?.blockId !== entry.blockId && (
                <button
                  onClick={() =>
                    setPicking({ blockId: entry.blockId, options: swapOptionsFor(entry.blockId) })
                  }
                >
                  Swap for…
                </button>
              )}
            </div>
            {picking?.blockId === entry.blockId && (
              <div className="swap-picker" role="group" aria-label={`Swap ${titleOf(block)} for…`}>
                {picking.options.length === 0 ? (
                  <p>No single block on the sheet makes room for this one.</p>
                ) : (
                  <>
                    <p>
                      Replace which? Blocks on the sheet whose removal makes room for this one,
                      lowest value first. Lasts until you rebuild.
                    </p>
                    <ul>
                      {picking.options.map((option) => {
                        const optionBlock = byId.get(option.blockId);
                        return (
                          <li key={option.blockId}>
                            <span className="swap-option-text">
                              <span className="block-title">{titleOf(optionBlock)}</span>
                              {optionBlock && (
                                <span className="hint">{valueParts(option, optionBlock)}</span>
                              )}
                            </span>
                            <button onClick={() => swap(entry.blockId, option)}>Replace</button>
                          </li>
                        );
                      })}
                    </ul>
                  </>
                )}
                <button onClick={() => setPicking(null)}>Cancel</button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
