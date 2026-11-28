import type { Block } from "./block";

interface BlockRowProps {
  block: Block;
  selected: boolean;
  onSelect: () => void;
  /** Put on the row, for example to see when it is on screen. */
  rowRef?: (element: HTMLElement | null) => void;
}

/** One block in the library list. Selecting it opens it in the editor panel. */
export function BlockRow({ block, selected, onSelect, rowRef }: BlockRowProps) {
  return (
    <li ref={rowRef}>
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
