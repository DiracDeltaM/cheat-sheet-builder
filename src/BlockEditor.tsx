import { useRef, useState } from "react";
import { BLOCK_KINDS, type Block, type BlockKind } from "./block";
import type { Library } from "./libraries";
import { MathText } from "./MathText";
import { suggestTags } from "./tags";
import { useViewRecording } from "./useViewRecording";

interface BlockEditorProps {
  block: Block;
  /** Tags already used in the library, offered as suggestions while typing. */
  knownTags: string[];
  /** The open library. */
  library: Library;
  /** Every library except the open one, offered under "Also in". */
  otherLibraries: Library[];
  /** The other libraries that hold this block. */
  alsoIn: Library[];
  onChange: (block: Block) => void;
  onMembershipChange: (libraryId: string, member: boolean) => void;
  /** Takes the block out of the open library, or out of every library if `everywhere`. */
  onRemove: (everywhere: boolean) => void;
  onClose: () => void;
  /** False while the library is hidden behind another tab, so the time isn't counted as a view. */
  shown: boolean;
  /** True if the block was created in this sitting, so the view is marked as writing it. */
  created: boolean;
}

/** "A", "A and B", "A, B and C". */
function listNames(libraries: Library[]): string {
  const names = libraries.map((library) => library.name);
  return names.length <= 1
    ? (names[0] ?? "")
    : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

function parseTags(text: string): string[] {
  return text
    .split(",")
    .map((tag) => tag.trim())
    .filter((tag) => tag !== "");
}

/**
 * The panel for editing one block. Give it `key={block.id}` so its local state
 * (preview, delete confirmation, tags as typed) resets when another block is opened.
 */
export function BlockEditor({
  block,
  knownTags,
  library,
  otherLibraries,
  alsoIn,
  onChange,
  onMembershipChange,
  onRemove,
  onClose,
  shown,
  created,
}: BlockEditorProps) {
  useViewRecording(block, shown, created);
  const [showPreview, setShowPreview] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  // Kept as typed so a trailing comma isn't swallowed while the user is mid-tag.
  const [tagsText, setTagsText] = useState(block.tags.join(", "));
  const tagsInputRef = useRef<HTMLInputElement>(null);

  const update = (changes: Partial<Block>) =>
    onChange({ ...block, ...changes, updatedAt: Date.now() });

  // Suggestions are for the tag after the last comma, the one being typed.
  const lastComma = tagsText.lastIndexOf(",");
  const finishedTagsText = tagsText.slice(0, lastComma + 1);
  const suggestions = suggestTags(
    tagsText.slice(lastComma + 1),
    knownTags,
    parseTags(finishedTagsText),
  );

  function changeTags(text: string) {
    setTagsText(text);
    update({ tags: parseTags(text) });
  }

  function acceptSuggestion(tag: string) {
    changeTags(`${finishedTagsText}${lastComma === -1 ? "" : " "}${tag}, `);
    tagsInputRef.current?.focus();
  }

  return (
    <div className="block-editor" aria-label={`Editing ${block.title || "untitled block"}`}>
      <label>
        Title
        <input
          value={block.title}
          onChange={(event) => update({ title: event.target.value })}
          placeholder="e.g. Well-ordering principle"
          autoFocus={block.title === ""}
        />
      </label>

      <div className="editor-row">
        <label>
          Kind
          <select
            value={block.kind}
            onChange={(event) => update({ kind: event.target.value as BlockKind })}
          >
            {BLOCK_KINDS.map((kind) => (
              <option key={kind} value={kind}>
                {kind}
              </option>
            ))}
          </select>
        </label>
        <label className="grow">
          Tags, separated by commas
          <input
            ref={tagsInputRef}
            value={tagsText}
            onChange={(event) => changeTags(event.target.value)}
            placeholder="e.g. induction, unit 2"
          />
        </label>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={block.trippedUp}
            onChange={(event) => update({ trippedUp: event.target.checked })}
          />
          Trips me up
        </label>
      </div>

      {suggestions.length > 0 && (
        <div className="tag-suggestions" role="group" aria-label="Existing tags">
          <span className="hint">Existing tags:</span>
          {suggestions.map((tag) => (
            <button key={tag} type="button" onClick={() => acceptSuggestion(tag)}>
              {tag}
            </button>
          ))}
        </div>
      )}

      {otherLibraries.length > 0 && (
        <fieldset className="also-in">
          <legend>Also in</legend>
          {otherLibraries.map((other) => (
            <label key={other.id} className="checkbox">
              <input
                type="checkbox"
                checked={alsoIn.some((member) => member.id === other.id)}
                onChange={(event) => onMembershipChange(other.id, event.target.checked)}
              />
              {other.name}
            </label>
          ))}
        </fieldset>
      )}

      <label>
        Content
        <textarea
          value={block.body}
          onChange={(event) => update({ body: event.target.value })}
          rows={10}
          placeholder="Plain text with maths in $...$ or \(...\), display maths in $$...$$ or \[...\]. Example: A set $S$ is countable if there is an injection $f: S \to \mathbb{N}$."
        />
      </label>

      <div className="editor-actions">
        <button onClick={() => setShowPreview(!showPreview)} aria-pressed={showPreview}>
          {showPreview ? "Hide preview" : "Show preview"}
        </button>
        {!confirmingDelete && (
          <button className="danger-outline" onClick={() => setConfirmingDelete(true)}>
            {alsoIn.length > 0 ? "Remove…" : "Delete…"}
          </button>
        )}
        <button className="primary" onClick={onClose}>
          Close
        </button>
      </div>

      {confirmingDelete &&
        (alsoIn.length > 0 ? (
          <div className="confirm" role="alert">
            <span>
              This block is also in {listNames(alsoIn)}. Remove it from {library.name} only, or
              delete it from every library? Deleting can't be undone.
            </span>
            <button className="danger-outline" onClick={() => onRemove(false)}>
              Remove from {library.name}
            </button>
            <button className="danger" onClick={() => onRemove(true)}>
              Delete everywhere
            </button>
            <button onClick={() => setConfirmingDelete(false)}>Cancel</button>
          </div>
        ) : (
          <div className="confirm" role="alert">
            <span>Delete this block? This can't be undone.</span>
            <button className="danger" onClick={() => onRemove(true)}>
              Delete
            </button>
            <button onClick={() => setConfirmingDelete(false)}>Cancel</button>
          </div>
        ))}

      {showPreview && (
        <div className="preview">
          {block.body.trim() === "" ? (
            <p className="hint">Nothing to preview yet. Type some content above.</p>
          ) : (
            <MathText text={block.body} />
          )}
        </div>
      )}
    </div>
  );
}
