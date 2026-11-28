import "katex/dist/katex.min.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { loadLibraries } from "./libraries";
import { loadSheets } from "./sheets";
import { loadSheetSettings } from "./sheetSettings";
import { loadBlocks } from "./storage";
import { loadViewLog } from "./viewLog";
import "./style.css";

// Loaded once, outside React: StrictMode runs component setup twice in development,
// and a second load would hide the warning about unreadable data.
const initial = loadBlocks();
const initialLibraries = loadLibraries(initial.blocks);
const initialSheets = loadSheets();
const legacySheet = loadSheetSettings();

declare global {
  interface Window {
    /** Prints the recorded views of blocks, and sightings in the review list, as a table, newest last. */
    viewLog: () => void;
  }
}

const seconds = (ms: number) => Math.round(ms / 100) / 10;

window.viewLog = () => {
  const titles = new Map(loadBlocks().blocks.map((block) => [block.id, block.title]));
  console.table(
    loadViewLog().map((view) => ({
      block: titles.get(view.blockId) || "(untitled or removed)",
      opened: new Date(view.openedAt).toLocaleString(),
      // Wall-clock time, including time spent in other tabs; the next two leave that out.
      "open (s)": seconds(view.closedAt - view.openedAt),
      "visible (s)": seconds(view.visibleMs),
      "active (s)": seconds(view.activeMs),
      created: view.created,
      lengthBefore: view.lengthBefore,
      editDistance: view.editDistance,
      changed: view.changed.join(", "),
      "seen in review": view.seenInReview === true,
    })),
  );
};

createRoot(document.getElementById("app")!).render(
  <StrictMode>
    <App
      initial={initial}
      initialLibraries={initialLibraries}
      initialSheets={initialSheets}
      legacySheet={legacySheet}
    />
  </StrictMode>,
);
