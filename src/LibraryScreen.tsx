import { useRef, useState } from "react";
// The sample library, served as a file to download and then upload.
import sampleFileUrl from "../samples/math314-tagged.json?url";
import { BLOCK_KINDS, createBlock, type Block, type BlockKind } from "./block";
import { BlockEditor } from "./BlockEditor";
import { BlockRow } from "./BlockRow";
import { EMPTY_FILTER, filterBlocks, type BlockFilter } from "./filter";
import { librariesWith, reviewAfterDaysOf, type Library } from "./libraries";
import { dueForReview } from "./review";
import { ReviewBanner } from "./ReviewBanner";
import { libraryTags } from "./tags";
import { useReviewSightings } from "./useReviewSightings";
import type { ViewEntry } from "./viewLog";

interface LibraryScreenProps {
  /** The open library's blocks. */
  blocks: Block[];
  /** Every block in every library, for tag suggestions. */
  allBlocks: Block[];
  /** The open library. */
  library: Library;
  libraries: Library[];
  onAdd: (block: Block) => void;
  onUpdate: (block: Block) => void;
  /** Takes the block out of the open library, or out of every library if `everywhere`. */
  onRemove: (blockId: string, everywhere: boolean) => void;
  onMembershipChange: (blockId: string, libraryId: string, member: boolean) => void;
  /** A file the user chose to upload blocks from. */
  onUploadFile: (file: File) => void;
  /** The open library's review days, checked with `isReviewAfterDays`. */
  onReviewDaysChange: (days: number) => void;
  /** Every recorded view and sighting, to find the blocks due for review. */
  views: ViewEntry[];
  /** False while another tab is in front. */
  shown: boolean;
}

/**
 * The library tab: a searchable list of the open library's blocks beside an editor
 * for the selected one. Give it `key={library.id}` so search and selection start
 * fresh in each library.
 */
export function LibraryScreen({
  blocks,
  allBlocks,
  library,
  libraries,
  onAdd,
  onUpdate,
  onRemove,
  onMembershipChange,
  onReviewDaysChange,
  onUploadFile,
  views,
  shown,
}: LibraryScreenProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // The block made by "+ New block", while it stays open: that view is the sitting it was written in.
  const [newBlockId, setNewBlockId] = useState<string | null>(null);

  function select(blockId: string | null) {
    setSelectedId(blockId);
    setNewBlockId(null);
  }
  const [filter, setFilter] = useState<BlockFilter>(EMPTY_FILTER);
  // True while the list shows only the blocks due for review.
  const [reviewing, setReviewing] = useState(false);
  const rowRef = useReviewSightings(reviewing && shown);
  const fileInput = useRef<HTMLInputElement>(null);
  const chooseFile = () => fileInput.current?.click();

  function addBlock() {
    const block = createBlock();
    onAdd(block);
    setFilter(EMPTY_FILTER); // so the new block is never hidden by a search
    setSelectedId(block.id);
    setNewBlockId(block.id);
  }

  const allTags = libraryTags(blocks);
  const reviewDays = reviewAfterDaysOf(library);
  const due = dueForReview(blocks, views, reviewDays, Date.now());
  const dueIds = new Set(due.map((block) => block.id));
  const matchingIds = new Set(
    filterBlocks(reviewing ? due : blocks, filter).map((block) => block.id),
  );
  const selected = blocks.find((block) => block.id === selectedId) ?? null;
  // The block being edited stays visible even if an edit makes it stop matching the search.
  const visible = blocks
    .filter((block) => block.id === selectedId || matchingIds.has(block.id))
    .sort((a, b) => b.createdAt - a.createdAt);
  const filtering = JSON.stringify(filter) !== JSON.stringify(EMPTY_FILTER);

  return (
    <>
      {blocks.length > 0 && (
        <ReviewBanner
          dueCount={due.length}
          days={reviewDays}
          onDaysChange={onReviewDaysChange}
          reviewing={reviewing}
          onReviewingChange={setReviewing}
        />
      )}
      <section className="toolbar" aria-label="Find blocks">
        <button className="primary" onClick={addBlock}>
          + New block
        </button>
        <button onClick={chooseFile}>Upload blocks</button>
        <input
          ref={fileInput}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            // Cleared, so choosing the same file again still counts as a choice.
            event.target.value = "";
            if (file) onUploadFile(file);
          }}
        />
        <input
          type="search"
          className="search"
          value={filter.text}
          onChange={(event) => setFilter({ ...filter, text: event.target.value })}
          placeholder="Search titles, content and tags"
          aria-label="Search"
        />
        <select
          value={filter.kind ?? ""}
          onChange={(event) =>
            setFilter({ ...filter, kind: (event.target.value || null) as BlockKind | null })
          }
          aria-label="Filter by kind"
        >
          <option value="">All kinds</option>
          {BLOCK_KINDS.map((kind) => (
            <option key={kind} value={kind}>
              {kind}
            </option>
          ))}
        </select>
        <select
          value={filter.tag ?? ""}
          onChange={(event) => setFilter({ ...filter, tag: event.target.value || null })}
          aria-label="Filter by tag"
          disabled={allTags.length === 0}
        >
          <option value="">All tags</option>
          {allTags.map((tag) => (
            <option key={tag} value={tag}>
              {tag}
            </option>
          ))}
        </select>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={filter.trippedUpOnly}
            onChange={(event) => setFilter({ ...filter, trippedUpOnly: event.target.checked })}
          />
          Only ones that trip me up
        </label>
      </section>

      <div className={selected ? "workspace editing" : "workspace"}>
        <section className="list-pane" aria-label="Library">
          {blocks.length === 0 ? (
            <div className="empty">
              <p>{library.name} is empty.</p>
              <p className="hint">
                Add a definition, theorem or problem you might want on a cheat sheet. You'll choose
                what actually goes on the sheet at exam time.
              </p>
              <div className="empty-actions">
                <button className="primary" onClick={addBlock}>
                  Add your first block
                </button>
                <button onClick={chooseFile}>Upload blocks from a file</button>
              </div>
              <p className="hint">
                Just trying the app?{" "}
                <a href={sampleFileUrl} download="math314-tagged.json">
                  Download 57 sample Math 314 blocks
                </a>
                , then upload that file.
              </p>
            </div>
          ) : visible.length === 0 && reviewing && dueIds.size === 0 ? (
            <div className="empty">
              <p>Every block here has been opened in the last {reviewDays} days.</p>
              <button onClick={() => setReviewing(false)}>Show all blocks</button>
            </div>
          ) : visible.length === 0 ? (
            <div className="empty">
              <p>No blocks match.</p>
              <button onClick={() => setFilter(EMPTY_FILTER)}>Clear search and filters</button>
            </div>
          ) : (
            <>
              {filtering && (
                <p className="count">
                  Showing {matchingIds.size} of {reviewing ? dueIds.size : blocks.length} blocks
                  {reviewing && " due for review"}
                </p>
              )}
              <ul className="block-list">
                {visible.map((block) => (
                  <BlockRow
                    key={block.id}
                    block={block}
                    selected={block.id === selectedId}
                    onSelect={() => select(block.id)}
                    rowRef={reviewing ? rowRef(block.id) : undefined}
                  />
                ))}
              </ul>
            </>
          )}
        </section>

        <section className="editor-pane" aria-label="Editor">
          {selected ? (
            <BlockEditor
              key={selected.id}
              block={selected}
              knownTags={libraryTags(allBlocks.filter((block) => block.id !== selected.id))}
              library={library}
              otherLibraries={libraries.filter((other) => other.id !== library.id)}
              alsoIn={librariesWith(libraries, selected.id).filter(
                (other) => other.id !== library.id,
              )}
              onChange={onUpdate}
              onMembershipChange={(libraryId, member) =>
                onMembershipChange(selected.id, libraryId, member)
              }
              onRemove={(everywhere) => {
                onRemove(selected.id, everywhere);
                select(null);
              }}
              onClose={() => select(null)}
              shown={shown}
              created={selected.id === newBlockId}
            />
          ) : (
            <p className="editor-placeholder hint">
              Select a block on the left to edit it, or add a new one.
            </p>
          )}
        </section>
      </div>
    </>
  );
}
