import type { Block } from "./block";

interface BlockRowProps {
  block: Block;
  selected: boolean;
  onSelect: () => void;
}

/** One block in the library list. Selecting it opens it in the editor panel. */
export function BlockRow({ block, selected, onSelect }: BlockRowProps) {
  return (
    <li>
      <button
        className={selected ? "block-row selected" : "block-row"}
        onClick={onSelect}
        aria-current={selected}
      >
        <span className="block-title">{block.title || "(untitled)"}</span>
        <span className="block-meta">
          <span className="kind">{block.kind}</span>
          {block.trippedUp && <span className="tripped">trips me up</span>}
          {block.tags.map((tag) => (
            <span key={tag} className="tag">
              {tag}
            </span>
          ))}
        </span>
      </button>
    </li>
  );
}
