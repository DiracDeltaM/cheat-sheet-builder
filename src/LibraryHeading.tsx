import { useState, type FormEvent } from "react";
import { libraryNameProblem, type Library } from "./libraries";

interface LibraryHeadingProps {
  library: Library;
  libraries: Library[];
  onRename: (name: string) => void;
  /** Saves the library's blocks as a file; greyed out while the library is empty. */
  onExport: () => void;
  canExport: boolean;
}

/** The open library's name as the page heading, with a way to rename it. */
export function LibraryHeading({
  library,
  libraries,
  onRename,
  onExport,
  canExport,
}: LibraryHeadingProps) {
  const [renaming, setRenaming] = useState(false);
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
