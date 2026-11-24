import { useEffect, useRef } from "react";
import type { Block } from "./block";
import { appendView, editDistance, isRealView, ViewClock, type ChangedField } from "./viewLog";

const INPUT_EVENTS = ["pointermove", "pointerdown", "keydown", "wheel", "scroll", "touchstart"];

function blockText(block: Block): string {
  return `${block.title}\n${block.body}`;
}

function changedFields(before: Block, after: Block): ChangedField[] {
  const changed: ChangedField[] = [];
  if (before.kind !== after.kind) changed.push("kind");
  if (before.tags.join("\n") !== after.tags.join("\n")) changed.push("tags");
  if (before.trippedUp !== after.trippedUp) changed.push("trippedUp");
  return changed;
}

/**
 * Records one view of `block` for as long as the calling component is mounted:
 * from opening until it is closed, replaced by another block, or the page is left.
 * `shown` is false while the library is hidden behind another tab. `created` marks
 * the sitting in which the block was written.
 */
export function useViewRecording(block: Block, shown: boolean, created: boolean): void {
  // The latest values, read when the view ends without restarting the effect on every keystroke.
  const latest = useRef({ block, shown, created });
  latest.current = { block, shown, created };
  const clockRef = useRef<ViewClock | null>(null);

  useEffect(() => {
    const isVisible = () => latest.current.shown && document.visibilityState === "visible";
    let openedAt = Date.now();
    let before = latest.current.block;
    let clock = new ViewClock(openedAt, isVisible());
    clockRef.current = clock;

    function record() {
      const now = Date.now();
      const after = latest.current.block;
      const entry = {
        blockId: after.id,
        openedAt,
        closedAt: now,
        ...clock.finish(now),
        created: latest.current.created,
        lengthBefore: before.title.length + before.body.length,
        editDistance: editDistance(blockText(before), blockText(after)),
        changed: changedFields(before, after),
      };
      if (!isRealView(entry)) return;
      try {
        appendView(entry);
      } catch (error) {
        // Losing one view is better than interrupting the user over it.
        console.warn("Couldn't save a view of this block:", error);
      }
    }

    const onInput = () => clock.input(Date.now());
    const onVisibility = () => clock.setVisible(isVisible(), Date.now());
    // The page may be closed without React unmounting anything, so the view is saved
    // here; if the page comes back from the browser's cache, a new view starts.
    const onPageHide = () => {
      record();
      openedAt = Date.now();
      before = latest.current.block;
      clock = new ViewClock(openedAt, isVisible());
      clockRef.current = clock;
    };

    for (const type of INPUT_EVENTS) {
      document.addEventListener(type, onInput, { capture: true, passive: true });
    }
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onPageHide);
    return () => {
      for (const type of INPUT_EVENTS) {
        document.removeEventListener(type, onInput, { capture: true });
      }
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onPageHide);
      record();
      clockRef.current = null;
    };
  }, []);

  // Switching between the Library and Sheet tabs.
  useEffect(() => {
    clockRef.current?.setVisible(shown && document.visibilityState === "visible", Date.now());
  }, [shown]);
}
