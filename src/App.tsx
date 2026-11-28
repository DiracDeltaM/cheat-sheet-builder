import { useState } from "react";
import type { Block } from "./block";
import {
  blocksInLibraries,
  deleteLibrary,
  deletionImpact,
  librariesWith,
  removeEverywhere,
  renameLibrary,
  setReviewAfterDays,
  saveLibraries,
  setMembership,
  type Library,
  type LibraryState,
} from "./libraries";
import { LibraryHeading } from "./LibraryHeading";
import { LibraryNav } from "./LibraryNav";
import { LibraryScreen } from "./LibraryScreen";
import { CutList } from "./CutList";
import { measureBlocks } from "./measureBlocks";
import { NeedList } from "./NeedList";
import { SheetForm, SheetPicker } from "./SheetPicker";
import {
  buildSheet,
  builtBlocks,
  changesSinceBuild,
  createSheet,
  deleteSheet,
  handChangeCount,
  offSheet,
  onSheetIds,
  putOnSheet,
  saveSheets,
  swapBlocks,
  takeOffSheet,
  updateSheet,
  withFontSize,
  withNeed,
  type BlockValueAtBuild,
  type Sheet,
  type SheetChange,
  type SheetState,
} from "./sheets";
import { buildLayout, chooseBlocks, swapOptions, valueAtBuild } from "./sheetBuild";
import { SheetScreen } from "./SheetScreen";
import {
  EMPTY_SHEET_SETTINGS,
  withHeadingOverride,
  withLibraryIds,
  type HeadingOverride,
  type SheetSettings,
} from "./sheetSettings";
import { saveBlocks, type LoadResult } from "./storage";
import { usePutOnFits } from "./usePutOnFits";
import { downloadText } from "./download";
import {
  applyUpload,
  blockFileText,
  exportFileName,
  MAX_UPLOAD_BYTES,
  readBlockFile,
  uploadLibraryName,
  type UploadTarget,
} from "./upload";
import { Notice } from "./Notice";
import { UploadPanel, type PendingUpload } from "./UploadPanel";
import { useViewLog } from "./useViewLog";
import { loadViewLog } from "./viewLog";

type SaveStatus = { kind: "idle" } | { kind: "saved" } | { kind: "failed"; message: string };
type Tab = "library" | "sheet";

interface AppProps {
  initial: LoadResult;
  initialLibraries: LibraryState;
  initialSheets: SheetState;
  /** The one sheet's settings saved before sheets per exam, which the first sheet made starts from. */
  legacySheet: SheetSettings;
}

export function App({ initial, initialLibraries, initialSheets, legacySheet }: AppProps) {
  const [blocks, setBlocks] = useState(initial.blocks);
  const [libraryState, setLibraryState] = useState(initialLibraries);
  const [sheetState, setSheetState] = useState(initialSheets);
  const [backupKey, setBackupKey] = useState(initial.backupKey);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>({ kind: "idle" });
  const [tab, setTab] = useState<Tab>("library");
  const [building, setBuilding] = useState(false);
  const [pendingUpload, setPendingUpload] = useState<PendingUpload | null>(null);
  // What the last upload or library deletion did, until dismissed.
  const [notice, setNotice] = useState<{ message: string; failed: boolean } | null>(null);

  const { libraries, activeId } = libraryState;
  const activeLibrary = libraries.find((library) => library.id === activeId) ?? libraries[0];
  const libraryBlocks = blocksInLibraries(blocks, libraries, [activeLibrary.id]);
  const activeSheet = sheetState.sheets.find((sheet) => sheet.id === sheetState.activeId) ?? null;
  // Until the user picks, a sheet draws from every library; ids of deleted libraries are ignored.
  const sheetLibraryIds = (
    activeSheet?.libraryIds ?? libraries.map((library) => library.id)
  ).filter((id) => libraries.some((library) => library.id === id));
  // The blocks a build would choose from now; the sheet shows only what was built.
  const sheetCandidates = blocksInLibraries(blocks, libraries, sheetLibraryIds);
  const putOnFitFor = usePutOnFits(activeSheet, blocks, tab === "sheet");
  const views = useViewLog();

  /** Runs the saves and shows whether they worked. */
  function saving(save: () => void) {
    try {
      save();
      setSaveStatus({ kind: "saved" });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setSaveStatus({ kind: "failed", message });
    }
  }

  function commit(nextBlocks: Block[], nextLibraries: LibraryState) {
    setBlocks(nextBlocks);
    setLibraryState(nextLibraries);
    saving(() => {
      saveBlocks(nextBlocks);
      saveLibraries(nextLibraries);
    });
  }

  function commitLibraries(nextLibraries: LibraryState) {
    commit(blocks, nextLibraries);
  }

  function addBlock(block: Block) {
    commit([block, ...blocks], {
      ...libraryState,
      libraries: setMembership(libraries, activeLibrary.id, block.id, true),
    });
  }

  function updateBlock(updated: Block) {
    commit(
      blocks.map((block) => (block.id === updated.id ? updated : block)),
      libraryState,
    );
  }

  /**
   * Takes the block out of the open library, or out of every library. A block
   * left in no library is deleted, since nothing could show it any more.
   */
  function removeBlock(blockId: string, everywhere: boolean) {
    const nextLibraries = everywhere
      ? removeEverywhere(libraries, blockId)
      : setMembership(libraries, activeLibrary.id, blockId, false);
    const stillShown = librariesWith(nextLibraries, blockId).length > 0;
    commit(stillShown ? blocks : blocks.filter((block) => block.id !== blockId), {
      ...libraryState,
      libraries: nextLibraries,
    });
  }

  async function readUpload(file: File) {
    if (file.size > MAX_UPLOAD_BYTES) {
      fail(`${file.name} is too big to be a file of blocks. Nothing was added.`);
      return;
    }
    let text: string;
    try {
      text = await file.text();
    } catch {
      fail(`${file.name} couldn't be opened. Nothing was added.`);
      return;
    }
    const result = readBlockFile(file.name, text);
    if (!result.ok) {
      fail(result.message);
      return;
    }
    setNotice(null);
    setPendingUpload({
      file: result.file,
      newLibraryName: uploadLibraryName(result.file.fileName, libraries),
    });

    function fail(message: string) {
      setPendingUpload(null);
      setNotice({ message, failed: true });
    }
  }

  function finishUpload(target: UploadTarget) {
    if (pendingUpload === null) return;
    const result = applyUpload(blocks, libraryState, pendingUpload.file, target);
    commit(result.blocks, result.libraryState);
    setPendingUpload(null);
    setNotice({ message: result.message, failed: false });
  }

  function deleteOpenLibrary() {
    const { onlyHere } = deletionImpact(libraries, activeLibrary.id);
    const result = deleteLibrary(blocks, libraryState, activeLibrary.id);
    commit(result.blocks, result.libraryState);
    const deleted =
      onlyHere.length === 0
        ? "no blocks were deleted"
        : onlyHere.length === 1
          ? "with the 1 block only in it"
          : `with the ${onlyHere.length} blocks only in it`;
    const replaced =
      libraries.length === 1
        ? ` An empty ${result.libraryState.libraries[0].name} takes its place.`
        : "";
    setNotice({ message: `${activeLibrary.name} deleted, ${deleted}.${replaced}`, failed: false });
  }

  function openLibrary(libraryId: string) {
    commitLibraries({ ...libraryState, activeId: libraryId });
    setTab("library");
  }

  function addLibrary(library: Library) {
    commitLibraries({ libraries: [...libraries, library], activeId: library.id });
    setTab("library");
  }

  function changeSheets(next: SheetState) {
    setSheetState(next);
    saving(() => saveSheets(next));
  }

  function changeActiveSheet(change: (sheet: Sheet) => Sheet) {
    if (activeSheet !== null) changeSheets(updateSheet(sheetState, activeSheet.id, change));
  }

  function addSheet(name: string, examDate: string) {
    // The very first sheet keeps the headings and libraries chosen before sheets per exam existed.
    const startFrom = sheetState.sheets.length === 0 ? legacySheet : EMPTY_SHEET_SETTINGS;
    const sheet = createSheet(name, examDate, startFrom);
    changeSheets({ sheets: [...sheetState.sheets, sheet], activeId: sheet.id });
  }

  /**
   * Measures every block in the sheet's libraries, values them from the view log
   * and chooses which go on the sheet. Runs just after "Building…" is drawn, since
   * it can take a second on a big library.
   */
  function build() {
    if (activeSheet === null) return;
    const sheet = activeSheet;
    const candidates = sheetCandidates;
    setBuilding(true);
    // Waits for the next frame to be drawn, so "Building…" shows before the work starts.
    requestAnimationFrame(() => setTimeout(run, 0));

    function run() {
      try {
        const now = Date.now();
        const layout = buildLayout(sheet);
        const { blockHeights, headingHeight } = measureBlocks(candidates, layout);
        const views = loadViewLog();
        const chosen = chooseBlocks({
          sheet,
          candidates,
          views,
          now,
          blockHeights,
          headingHeight,
          layout,
        });
        changeActiveSheet((current) => buildSheet(current, candidates, chosen, now));
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        setSaveStatus({ kind: "failed", message: `the sheet couldn't be built (${message})` });
      } finally {
        setBuilding(false);
      }
    }
  }

  /**
   * The blocks on the open sheet whose removal makes room for a cut one. Measures
   * them now, at the sheet's current layout, since the sheet shows current text.
   */
  function swapOptionsFor(blockId: string): BlockValueAtBuild[] {
    const build = activeSheet?.build;
    if (activeSheet === null || build == null) return [];
    const measured = new Set([...onSheetIds(build), blockId]);
    const layout = buildLayout(activeSheet);
    const { blockHeights, headingHeight } = measureBlocks(
      blocks.filter((block) => measured.has(block.id)),
      layout,
    );
    return swapOptions({
      sheet: activeSheet,
      build,
      blocks,
      views: loadViewLog(),
      blockId,
      blockHeights,
      headingHeight,
      layout,
    });
  }

  /** Takes a block off the open sheet until the next build, keeping its value at the build for the cut list. */
  function takeOff(blockId: string) {
    const block = blocks.find((candidate) => candidate.id === blockId);
    if (block === undefined) return;
    const views = loadViewLog();
    changeActiveSheet((sheet) =>
      sheet.build === null
        ? sheet
        : takeOffSheet(sheet, valueAtBuild(sheet, sheet.build, block, views)),
    );
  }

  function changeHeadingOverride(blockId: string, override: HeadingOverride | undefined) {
    changeActiveSheet((sheet) => withHeadingOverride(sheet, blockId, override));
  }

  function toggleSheetLibrary(libraryId: string, ticked: boolean) {
    const others = sheetLibraryIds.filter((id) => id !== libraryId);
    // Kept in the sidebar's order, so the choice reads the same way everywhere.
    const chosen = ticked ? [...others, libraryId] : others;
    const ordered = libraries.map((library) => library.id).filter((id) => chosen.includes(id));
    changeActiveSheet((sheet) => withLibraryIds(sheet, ordered));
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            ∑
          </span>
          <h1>
            Cheat Sheet <span>Builder</span>
          </h1>
        </div>
        <nav className="tabs" role="tablist" aria-label="Screens" aria-orientation="vertical">
          <button role="tab" aria-selected={tab === "library"} onClick={() => setTab("library")}>
            <span>Library</span>
            <span className="tab-count">{libraryBlocks.length}</span>
          </button>
          <button role="tab" aria-selected={tab === "sheet"} onClick={() => setTab("sheet")}>
            <span>Sheet</span>
          </button>
        </nav>
        <LibraryNav
          libraries={libraries}
          activeId={activeLibrary.id}
          libraryTabOpen={tab === "library"}
          onOpen={openLibrary}
          onCreate={addLibrary}
        />
        <p className="save-status" aria-live="polite">
          {saveStatus.kind === "saved" && "All changes saved in this browser"}
          {saveStatus.kind === "failed" && (
            <span className="error">Couldn't save: {saveStatus.message}</span>
          )}
        </p>
      </aside>

      <main>
        <header className="page-header">
          {tab === "library" ? (
            <LibraryHeading
              key={activeLibrary.id}
              library={activeLibrary}
              libraries={libraries}
              onRename={(name) =>
                commitLibraries({
                  ...libraryState,
                  libraries: renameLibrary(libraries, activeLibrary.id, name),
                })
              }
              canExport={libraryBlocks.length > 0}
              deletion={deletionImpact(libraries, activeLibrary.id)}
              isLastLibrary={libraries.length === 1}
              onDelete={deleteOpenLibrary}
              onExport={() =>
                downloadText(exportFileName(activeLibrary.name), blockFileText(libraryBlocks))
              }
            />
          ) : (
            <h2>Sheet</h2>
          )}
          <p className="hint">
            {tab === "library"
              ? "Definitions, theorems and problems you collect through the semester."
              : "One sheet per exam: build it to lay out its libraries' blocks, grouped by topic, on a two-sided letter page."}
          </p>
        </header>

        {backupKey && (
          <div className="banner" role="alert">
            <span>
              Some saved data couldn't be read. Everything readable was loaded, and a copy of the
              original was kept in this browser's storage under <code>{backupKey}</code>.
            </span>
            <button onClick={() => setBackupKey(null)}>Dismiss</button>
          </div>
        )}

        {/* The library stays mounted while hidden, so its search and selection survive a trip to the sheet. */}
        <div hidden={tab !== "library"}>
          {pendingUpload && (
            <UploadPanel
              pending={pendingUpload}
              openLibraryName={activeLibrary.name}
              onChoose={finishUpload}
              onCancel={() => setPendingUpload(null)}
            />
          )}
          {notice && (
            <Notice
              message={notice.message}
              failed={notice.failed}
              onClose={() => setNotice(null)}
            />
          )}
          <LibraryScreen
            key={activeLibrary.id}
            blocks={libraryBlocks}
            allBlocks={blocks}
            library={activeLibrary}
            libraries={libraries}
            shown={tab === "library"}
            views={views}
            onUploadFile={readUpload}
            onAdd={addBlock}
            onUpdate={updateBlock}
            onRemove={removeBlock}
            onMembershipChange={(blockId, libraryId, member) =>
              commitLibraries({
                ...libraryState,
                libraries: setMembership(libraries, libraryId, blockId, member),
              })
            }
            onReviewDaysChange={(days) =>
              commitLibraries({
                ...libraryState,
                libraries: setReviewAfterDays(libraries, activeLibrary.id, days),
              })
            }
          />
        </div>
        {tab === "sheet" &&
          (activeSheet === null ? (
            <div className="empty sheet-start">
              <p>Make a sheet for each exam.</p>
              <p className="hint">
                Give it the exam's name and date, then choose its libraries and build it.
              </p>
              <SheetForm sheets={sheetState.sheets} onSubmit={addSheet} />
            </div>
          ) : (
            <>
              <SheetPicker
                key={activeSheet.id}
                sheets={sheetState.sheets}
                active={activeSheet}
                onSelect={(sheetId) => changeSheets({ ...sheetState, activeId: sheetId })}
                onCreate={addSheet}
                onEdit={(name, examDate) =>
                  changeActiveSheet((sheet) => ({ ...sheet, name: name.trim(), examDate }))
                }
                onDelete={() => changeSheets(deleteSheet(sheetState, activeSheet.id))}
              />
              {libraries.length > 1 && (
                <fieldset className="sheet-libraries">
                  <legend>Libraries on this sheet</legend>
                  {libraries.map((library) => (
                    <label key={library.id} className="checkbox">
                      <input
                        type="checkbox"
                        checked={sheetLibraryIds.includes(library.id)}
                        onChange={(event) => toggleSheetLibrary(library.id, event.target.checked)}
                      />
                      {library.name} ({library.blockIds.length})
                    </label>
                  ))}
                </fieldset>
              )}
              {sheetCandidates.length > 0 && (
                <NeedList
                  blocks={sheetCandidates}
                  libraries={libraries}
                  needs={activeSheet.needs}
                  onChange={(blockId, level) =>
                    changeActiveSheet((sheet) => withNeed(sheet, blockId, level))
                  }
                />
              )}
              {sheetLibraryIds.length === 0 ? (
                <div className="empty">
                  <p>No libraries are ticked for this sheet.</p>
                  <p className="hint">Tick one or more libraries above, then build the sheet.</p>
                </div>
              ) : activeSheet.build === null ? (
                <div className="empty">
                  <p>This sheet hasn't been built yet.</p>
                  <p className="hint">
                    Building lays out the blocks in its libraries. The sheet then stays as it is
                    until you build it again.
                  </p>
                  <button className="primary" onClick={build} disabled={building}>
                    {building ? "Building…" : "Build sheet"}
                  </button>
                </div>
              ) : (
                <>
                  <SheetBuildStatus
                    builtAt={activeSheet.build.builtAt}
                    changes={changesSinceBuild(activeSheet.build, sheetCandidates, activeSheet)}
                    handChanges={handChangeCount(activeSheet.build)}
                    building={building}
                    onRebuild={build}
                  />
                  <SheetScreen
                    key={activeSheet.id}
                    blocks={builtBlocks(activeSheet.build, blocks)}
                    headingOverrides={activeSheet.headingOverrides}
                    onHeadingOverrideChange={changeHeadingOverride}
                    onTakeOff={takeOff}
                    manualFontSize={activeSheet.fontSize}
                    onManualFontSizeChange={(fontSize) =>
                      changeActiveSheet((sheet) => withFontSize(sheet, fontSize))
                    }
                    onOpenLibrary={() => setTab("library")}
                  />
                  <CutList
                    entries={offSheet(activeSheet.build)}
                    blocks={blocks}
                    fitFor={putOnFitFor}
                    onPutOn={(blockId) => changeActiveSheet((sheet) => putOnSheet(sheet, blockId))}
                    swapOptionsFor={swapOptionsFor}
                    onSwap={(swapIn, swapOut) =>
                      changeActiveSheet((sheet) => swapBlocks(sheet, swapIn, swapOut))
                    }
                  />
                </>
              )}
            </>
          ))}
      </main>
    </div>
  );
}

interface SheetBuildStatusProps {
  builtAt: number;
  /** What the build used that is different now. */
  changes: SheetChange[];
  /** How many blocks were put on or taken off by hand since the build; rebuilding undoes them. */
  handChanges: number;
  /** True while a build is running. */
  building: boolean;
  onRebuild: () => void;
}

const CHANGE_MESSAGES: Record<SheetChange, string> = {
  blocks: "Blocks were added to or removed from its libraries since.",
  need: "Need levels were changed since.",
  flags: '"Trips me up" marks were changed since.',
  "font size": "The font size was changed since.",
};

/** When the open sheet was built, and what has changed since. */
function SheetBuildStatus({
  builtAt,
  changes,
  handChanges,
  building,
  onRebuild,
}: SheetBuildStatusProps) {
  const changed = changes.length > 0;
  const when = new Date(builtAt).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
  return (
    <div className={changed ? "sheet-build sheet-build-changed" : "sheet-build"} role="status">
      <span>
        Built {when}.
        {changed
          ? ` ${changes.map((change) => CHANGE_MESSAGES[change]).join(" ")} Rebuild to use them.`
          : " It stays as it is until you build it again."}
        {handChanges > 0 &&
          ` You put on or took off ${handChanges === 1 ? "1 block" : `${handChanges} blocks`} by hand; rebuilding undoes ${handChanges === 1 ? "that" : "those changes"}.`}
      </span>
      <button className={changed ? "primary" : undefined} onClick={onRebuild} disabled={building}>
        {building ? "Building…" : "Rebuild"}
      </button>
    </div>
  );
}
