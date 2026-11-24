import type { Block } from "./block";
import type { CutReason } from "./select";
import type { CutEntry } from "./sheets";

const REASONS: Record<CutReason, string> = {
  "lower value": "Worth less for its space than the blocks kept.",
  "flagged overflow":
    'Marked "trips me up", but the flagged blocks alone don\'t fit, and this one is worth less than those kept.',
  "too tall": "Too tall to fit on the sheet even alone.",
};

/** The numbers behind a cut block's value, so a surprising cut can be traced to its cause. */
function valueParts(entry: CutEntry, block: Block): string {
  const views = entry.unknown
    ? "no views counted yet (unknown)"
    : entry.spike === 0
      ? "viewed, no bursts (read as known)"
      : `view bursts ${entry.spike.toFixed(2)}`;
  return `Value ${entry.value.toFixed(2)}: need ${entry.need} · ${views} · ${block.kind}`;
}

interface CutListProps {
  cut: CutEntry[];
  /** Every block, to look up the cut ones; a block deleted since the build is left out. */
  blocks: Block[];
}

/** What the last build left off the sheet, and why. */
export function CutList({ cut, blocks }: CutListProps) {
  const byId = new Map(blocks.map((block) => [block.id, block]));
  const entries = cut.flatMap((entry) => {
    const block = byId.get(entry.blockId);
    return block ? [{ entry, block }] : [];
  });
  if (entries.length === 0) return null;
  const flaggedCut = entries.filter(({ entry }) => entry.reason === "flagged overflow").length;

  return (
    <section className="cut-list" aria-label="Cut from the sheet">
      <h2>Cut ({entries.length}): what didn't make it, and why</h2>
      {flaggedCut > 0 && (
        <p className="banner" role="alert">
          {flaggedCut === 1
            ? 'A "trips me up" block was cut'
            : `${flaggedCut} "trips me up" blocks were cut`}
          : the flagged blocks alone don't fit. Flags set long ago may no longer apply.
        </p>
      )}
      <ul>
        {entries.map(({ entry, block }) => (
          <li key={entry.blockId}>
            <span className="block-title">{block.title || "(untitled)"}</span>
            <span>{REASONS[entry.reason]}</span>
            {entry.reason !== "too tall" && (
              <span className="hint">{valueParts(entry, block)}</span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
