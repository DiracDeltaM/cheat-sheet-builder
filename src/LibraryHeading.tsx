import { useState, type FormEvent } from "react";
import {
  FIRST_LIBRARY_NAME,
  libraryNameProblem,
  type DeletionImpact,
  type Library,
} from "./libraries";

interface LibraryHeadingProps {
  library: Library;
  libraries: Library[];
  onRename: (name: string) => void;
  /** Saves the library's blocks as a file; greyed out while the library is empty. */
  onExport: () => void;
  canExport: boolean;
  /** What deleting the library would do to its blocks, shown before the user confirms. */
  deletion: DeletionImpact;
  /** True if this is the only library, so an empty one takes its place. */
  isLastLibrary: boolean;
  onDelete: () => void;
}

const blocksCount = (n: number) => (n === 1 ? "1 block is" : `${n} blocks are`);

/** What the confirmation says deleting the library will do. */
function deletionText(name: string, deletion: DeletionImpact, isLastLibrary: boolean): string {
  const { onlyHere, shared, sharedWith } = deletion;
  const parts = [`Delete ${name}?`];
  if (onlyHere.length === 0 && shared.length === 0) parts.push("It has no blocks.");
  if (onlyHere.length > 0) {
    parts.push(`${blocksCount(onlyHere.length)} only here and will be deleted.`);
  }
  if (shared.length > 0) {
    const stay = shared.length === 1 ? "stays" : "stay";
    parts.push(`${blocksCount(shared.length)} also in ${sharedWith.join(", ")} and ${stay} there.`);
  }
  if (isLastLibrary) parts.push(`An empty ${FIRST_LIBRARY_NAME} takes its place.`);
  if (onlyHere.length > 0) {
    const them = onlyHere.length === 1 ? "it" : "them";
    parts.push(`This can't be undone: Export first if you might want ${them} back.`);
  }
  return parts.join(" ");
}

/** The open library's name as the page heading, with a way to rename it. */
export function LibraryHeading({
  library,
  libraries,
  onRename,
  onExport,
  canExport,
  deletion,
  isLastLibrary,
  onDelete,
}: LibraryHeadingProps) {
  const [renaming, setRenaming] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [name, setName] = useState(library.name);
  const [problem, setProblem] = useState<string | null>(null);

  function submit(event: FormEvent) {
    event.preventDefault();
    const nameProblem = libraryNameProblem(libraries, name, library.id);
    if (nameProblem !== null) {
      setProblem(nameProblem);
      return;
    }
    onRename(name);
    setRenaming(false);
  }

  if (confirmingDelete) {
    return (
      <div className="library-heading">
        <h2>{library.name}</h2>
        <div className="library-delete-confirm" role="alertdialog" aria-label="Delete library">
          <p>{deletionText(library.name, deletion, isLastLibrary)}</p>
          <button
            className="danger"
            onClick={() => {
              setConfirmingDelete(false);
              onDelete();
            }}
          >
            Delete
          </button>
          <button onClick={() => setConfirmingDelete(false)} autoFocus>
            Cancel
          </button>
        </div>
      </div>
    );
  }

  if (!renaming) {
    return (
      <div className="library-heading">
        <h2>{library.name}</h2>
        <button
          onClick={() => {
            setName(library.name);
            setRenaming(true);
          }}
        >
          Rename
        </button>
        <button
          onClick={onExport}
          disabled={!canExport}
          title={
            canExport
              ? "Save this library's blocks as a JSON file, which Upload blocks can read"
              : "Nothing to export: this library is empty"
          }
        >
          Export
        </button>
        <button onClick={() => setConfirmingDelete(true)}>Delete library</button>
      </div>
    );
  }

  return (
    <form className="library-heading" onSubmit={submit}>
      <input
        value={name}
        onChange={(event) => {
          setName(event.target.value);
          setProblem(null);
        }}
        aria-label="Library name"
        aria-invalid={problem !== null}
        autoFocus
      />
      <button type="submit" className="primary">
        Save
      </button>
      <button type="button" onClick={() => setRenaming(false)}>
        Cancel
      </button>
      {problem && <p className="error library-heading-problem">{problem}</p>}
    </form>
  );
}
