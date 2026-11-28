import { useCallback, useEffect, useRef } from "react";
import { recordView } from "./useViewLog";
import { SIGHTING_MS, sightingEntry } from "./viewLog";

/** The share of a row that must be on screen for it to count as on screen. */
const ON_SCREEN_SHARE = 0.5;

type RowRef = (element: HTMLElement | null) => void;

/**
 * While `active` (the review list showing, with the library tab in front), records
 * a sighting of each row that stays on screen for `SIGHTING_MS`, once per block
 * each time the review list is shown. Returns the ref to put on each block's row.
 */
export function useReviewSightings(active: boolean): (blockId: string) => RowRef {
  const rows = useRef(new Map<Element, string>());
  const observer = useRef<IntersectionObserver | null>(null);
  const refs = useRef(new Map<string, RowRef>());

  useEffect(() => {
    if (!active) return;
    const seen = new Set<string>();
    const timers = new Map<string, number>();
    const stopTimer = (blockId: string) => {
      window.clearTimeout(timers.get(blockId));
      timers.delete(blockId);
    };
    const watcher = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const blockId = rows.current.get(entry.target);
          if (blockId === undefined || seen.has(blockId)) continue;
          if (!entry.isIntersecting) {
            stopTimer(blockId);
          } else if (!timers.has(blockId)) {
            const onScreenAt = Date.now();
            const timer = window.setTimeout(() => {
              timers.delete(blockId);
              if (document.visibilityState !== "visible") return;
              seen.add(blockId);
              recordView(sightingEntry(blockId, onScreenAt, Date.now()));
            }, SIGHTING_MS);
            timers.set(blockId, timer);
          }
        }
      },
      { threshold: ON_SCREEN_SHARE },
    );
    for (const row of rows.current.keys()) watcher.observe(row);
    observer.current = watcher;
    // Leaving the browser tab pauses sightings: a row left on screen there wasn't seen.
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        for (const row of rows.current.keys()) {
          watcher.unobserve(row);
          watcher.observe(row); // reports every row afresh, restarting the timers
        }
      } else {
        for (const blockId of [...timers.keys()]) stopTimer(blockId);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      watcher.disconnect();
      observer.current = null;
      for (const blockId of [...timers.keys()]) stopTimer(blockId);
    };
  }, [active]);

  // One stable ref per block, so a re-render doesn't restart its timer.
  return useCallback((blockId: string) => {
    let ref = refs.current.get(blockId);
    if (ref === undefined) {
      let current: HTMLElement | null = null;
      ref = (element) => {
        if (current !== null) {
          rows.current.delete(current);
          observer.current?.unobserve(current);
        }
        current = element;
        if (element !== null) {
          rows.current.set(element, blockId);
          observer.current?.observe(element);
        }
      };
      refs.current.set(blockId, ref);
    }
    return ref;
  }, []);
}
