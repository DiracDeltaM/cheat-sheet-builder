import { useState, type FormEvent } from "react";
import { createLibrary, libraryNameProblem, type Library } from "./libraries";

interface LibraryNavProps {
  libraries: Library[];
  activeId: string;
  /** True while the Library tab is showing, so the open library is marked as current. */
  libraryTabOpen: boolean;
  onOpen: (libraryId: string) => void;
  onCreate: (library: Library) => void;
}

/** The sidebar's list of libraries, with a form for starting a new one. */
export function LibraryNav({
  libraries,
  activeId,
  libraryTabOpen,
  onOpen,
  onCreate,
}: LibraryNavProps) {
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [problem, setProblem] = useState<string | null>(null);

  function submit(event: FormEvent) {
    event.preventDefault();
    const nameProblem = libraryNameProblem(libraries, name);
    if (nameProblem !== null) {
      setProblem(nameProblem);
      return;
    }
    onCreate(createLibrary(name));
    setCreating(false);
    setName("");
  }

  return (
    <nav className="library-nav" aria-label="Libraries">
      <p className="library-nav-label">Libraries</p>
      <ul>
        {libraries.map((library) => (
          <li key={library.id}>
            <button
              aria-current={libraryTabOpen && library.id === activeId ? "page" : undefined}
              onClick={() => onOpen(library.id)}
            >
              <span className="library-nav-name">{library.name}</span>
              <span className="tab-count">{library.blockIds.length}</span>
            </button>
          </li>
        ))}
      </ul>
      {creating ? (
        <form className="library-nav-form" onSubmit={submit}>
          <input
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setProblem(null);
            }}
            placeholder="Midterm 3"
            aria-label="New library's name"
            aria-invalid={problem !== null}
            autoFocus
          />
          {problem && <p className="library-nav-problem">{problem}</p>}
          <div className="library-nav-form-actions">
            <button type="submit" className="primary">
              Create
            </button>
            <button
              type="button"
              onClick={() => {
                setCreating(false);
                setName("");
                setProblem(null);
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <button className="library-nav-new" onClick={() => setCreating(true)}>
          + New library
        </button>
      )}
    </nav>
  );
}
