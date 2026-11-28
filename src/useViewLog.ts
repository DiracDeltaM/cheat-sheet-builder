import { useEffect, useState } from "react";
import { appendView, loadViewLog, type ViewEntry } from "./viewLog";

/** Sent on `window` after an entry is saved, so every screen showing the log can reread it. */
const VIEW_LOG_CHANGED = "cheat-sheet-builder:view-log-changed";

/** Saves one entry to the view log, and tells the screens that show it. */
export function recordView(entry: ViewEntry): void {
  try {
    appendView(entry);
  } catch (error) {
    // Losing one view is better than interrupting the user over it.
    console.warn("Couldn't save a view of this block:", error);
    return;
  }
  window.dispatchEvent(new Event(VIEW_LOG_CHANGED));
}

/** The saved view log, reread whenever an entry is recorded. */
export function useViewLog(): ViewEntry[] {
  const [views, setViews] = useState(loadViewLog);
  useEffect(() => {
    const reload = () => setViews(loadViewLog());
    window.addEventListener(VIEW_LOG_CHANGED, reload);
    return () => window.removeEventListener(VIEW_LOG_CHANGED, reload);
  }, []);
  return views;
}
