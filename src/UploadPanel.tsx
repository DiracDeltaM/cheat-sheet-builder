import type { BlockFile, UploadTarget } from "./upload";

/** Where an upload stands: waiting for the user to choose where it goes, or finished. */
export type UploadState =
  | { kind: "choosing"; file: BlockFile; newLibraryName: string }
  | { kind: "done"; message: string }
  | { kind: "failed"; message: string };

interface UploadPanelProps {
  state: UploadState;
  /** The library open on the Library tab, offered as the other place to put the blocks. */
  openLibraryName: string;
  onChoose: (target: UploadTarget) => void;
  onClose: () => void;
}

/** Asks where an uploaded file's blocks go, then says what happened. */
export function UploadPanel({ state, openLibraryName, onChoose, onClose }: UploadPanelProps) {
  if (state.kind !== "choosing") {
    return (
      <div
        className={state.kind === "failed" ? "upload-panel failed" : "upload-panel"}
        role={state.kind === "failed" ? "alert" : "status"}
      >
        <span className="upload-text">{state.message}</span>
        <button onClick={onClose}>Dismiss</button>
      </div>
    );
  }
  const { file, newLibraryName } = state;
  const blocks = file.blocks.length === 1 ? "1 block" : `${file.blocks.length} blocks`;
  return (
    <div className="upload-panel" role="group" aria-label="Upload blocks">
      <span className="upload-text">
        {file.fileName}: {blocks}
        {file.unreadable > 0 && ` (and ${file.unreadable} that couldn't be read)`}. Add them to:
      </span>
      <button className="primary" onClick={() => onChoose("new library")}>
        New library "{newLibraryName}"
      </button>
      <button onClick={() => onChoose("open library")}>This library ({openLibraryName})</button>
      <button onClick={onClose}>Cancel</button>
    </div>
  );
}
