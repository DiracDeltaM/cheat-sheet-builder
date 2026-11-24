import { useState } from "react";
import type { Block } from "./block";
import { EMPTY_FILTER, filterBlocks } from "./filter";
import { librariesWith, type Library } from "./libraries";
import { NEED_LEVELS, needOf, type NeedLevel, type Needs } from "./sheets";

interface NeedListProps {
  /** The blocks in the sheet's libraries. */
  blocks: Block[];
  libraries: Library[];
  needs: Needs;
  onChange: (blockId: string, level: NeedLevel) => void;
}

/**
 * How much each block is needed for this sheet's exam. Collapsed by default, since
 * most blocks stay at normal; blocks in more than one library name them, so their
 * need is set for this exam on purpose rather than assumed from another.
 */
export function NeedList({ blocks, libraries, needs, onChange }: NeedListProps) {
  const [query, setQuery] = useState("");
  const shown = filterBlocks(blocks, { ...EMPTY_FILTER, text: query });
  const setCount = blocks.filter((block) => needOf(needs, block.id) !== "normal").length;

  return (
    <details className="need-list">
      <summary>
        <span className="need-list-title">Need for this exam</span>
        <span className="hint">
          {setCount === 0
            ? `all ${blocks.length} blocks at normal`
            : `${setCount} set, ${blocks.length - setCount} at normal`}
        </span>
      </summary>
      <p className="hint">
        Mark the blocks this exam needs more or less than usual. Need will help decide which blocks
        go on the sheet once the app chooses them; for now it's saved with this sheet.
      </p>
      <input
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Search titles, content and tags"
        aria-label="Search blocks to set their need"
      />
      {shown.length === 0 ? (
        <p className="hint need-list-empty">No blocks match "{query.trim()}".</p>
      ) : (
        <ul>
          {shown.map((block) => {
            const holding = librariesWith(libraries, block.id);
            const level = needOf(needs, block.id);
            const title = block.title || "(untitled)";
            return (
              <li key={block.id} className={level === "normal" ? undefined : "need-set"}>
                <span className="need-list-block">
                  <span className="block-title">{title}</span>
                  {holding.length > 1 && (
                    <span className="shared">
                      shared: {holding.map((library) => library.name).join(", ")}
                    </span>
                  )}
                </span>
                <span className="need-switch" role="group" aria-label={`Need for ${title}`}>
                  {NEED_LEVELS.map((option) => (
                    <button
                      key={option}
                      aria-pressed={option === level}
                      onClick={() => onChange(block.id, option)}
                    >
                      {option}
                    </button>
                  ))}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </details>
  );
}
