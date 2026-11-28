interface NoticeProps {
  message: string;
  /** True if something went wrong, so the notice is shown as a warning. */
  failed?: boolean;
  onClose: () => void;
}

/** A message about what the last action did, until dismissed. */
export function Notice({ message, failed = false, onClose }: NoticeProps) {
  return (
    <div
      className={failed ? "upload-panel failed" : "upload-panel"}
      role={failed ? "alert" : "status"}
    >
      <span className="upload-text">{message}</span>
      <button onClick={onClose}>Dismiss</button>
    </div>
  );
}
