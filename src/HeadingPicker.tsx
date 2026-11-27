import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import type { Block } from "./block";
import type { HeadingOverride } from "./sheetSettings";
import { tagKey } from "./tags";

/** The label of the group of blocks that sit under no heading. */
export const NO_HEADING_LABEL = "Other";

interface HeadingPickerProps {
  /** The block whose heading is being chosen, with its tags in their preferred spelling. */
  block: Block;
  /** The heading the automatic rule gives this block, or null if it gives none. */
  automaticHeading: string | null;
  /** The user's current choice; undefined while the block follows the automatic rule. */
  override: HeadingOverride | undefined;
  style: CSSProperties;
  onChoose: (override: HeadingOverride | undefined) => void;
  /** Takes the block off the sheet until the next build; given only for a built sheet. */
  onTakeOff?: () => void;
  onClose: () => void;
}

/**
 * A small panel for choosing the heading one block sits under on the sheet:
 * the automatic one, any of the block's tags, none, or one the user types. It
 * can also take the block off the sheet.
 */
export function HeadingPicker({
  block,
  automaticHeading,
  override,
  style,
  onChoose,
  onTakeOff,
  onClose,
}: HeadingPickerProps) {
  const [typed, setTyped] = useState("");
  const [typedError, setTypedError] = useState<string | null>(null);
  const firstOptionRef = useRef<HTMLButtonElement>(null);

  // Keyboard users land in the panel when it opens.
  useEffect(() => firstOptionRef.current?.focus(), []);

  // Escape leaves it.
  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);

  function submitTyped(event: FormEvent) {
    event.preventDefault();
    const heading = typed.trim();
    if (heading === "") {
      setTypedError("Type a heading first.");
      return;
    }
    onChoose(heading);
  }

  const tags = [...new Set(block.tags)];
  const isChosenTag = (tag: string) =>
    typeof override === "string" && tagKey(override) === tagKey(tag);
  const typedOverride = typeof override === "string" && !tags.some(isChosenTag) ? override : null;

  return (
    <div
      className="heading-picker"
      role="dialog"
      aria-label={`Heading for ${block.title || "(untitled)"}`}
      style={style}
    >
      <p className="heading-picker-title">
        Heading for <strong>{block.title || "(untitled)"}</strong>
      </p>
      <div className="heading-picker-options">
        <button
          ref={firstOptionRef}
          aria-pressed={override === undefined}
          onClick={() => onChoose(undefined)}
        >
          Automatic ({automaticHeading ?? NO_HEADING_LABEL})
        </button>
        {tags.map((tag) => (
          <button key={tag} aria-pressed={isChosenTag(tag)} onClick={() => onChoose(tag)}>
            {tag}
          </button>
        ))}
        {typedOverride !== null && <button aria-pressed>{typedOverride}</button>}
        <button aria-pressed={override === null} onClick={() => onChoose(null)}>
          No heading
        </button>
      </div>
      <form className="heading-picker-typed" onSubmit={submitTyped}>
        <label>
          <span>Or type a heading</span>
          <input
            value={typed}
            onChange={(event) => {
              setTyped(event.target.value);
              setTypedError(null);
            }}
            placeholder="Big O Notation"
            aria-invalid={typedError !== null}
          />
        </label>
        <button type="submit">Use</button>
      </form>
      {typedError && <p className="error heading-picker-error">{typedError}</p>}
      <div className="heading-picker-footer">
        <button onClick={onClose}>Close</button>
        {onTakeOff && <button onClick={onTakeOff}>Take off sheet</button>}
      </div>
    </div>
  );
}
