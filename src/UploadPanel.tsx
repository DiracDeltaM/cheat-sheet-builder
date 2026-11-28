import type { BlockFile, UploadTarget } from "./upload";

/** A file that has been read, waiting for the user to choose where its blocks go. */
export interface PendingUpload {
  file: BlockFile;
  newLibraryName: string;
}

interface UploadPanelProps {
  pending: PendingUpload;
  /** The library open on the Library tab, offered as the other place to put the blocks. */
  openLibraryName: string;
  onChoose: (target: UploadTarget) => void;
  onCancel: () => void;
}

/** Asks where an uploaded file's blocks go. */
export function UploadPanel({ pending, openLibraryName, onChoose, onCancel }: UploadPanelProps) {
  const { file, newLibraryName } = pending;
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
      <button onClick={onCancel}>Cancel</button>
    </div>
  );
}
