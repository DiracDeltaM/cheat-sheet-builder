import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { Block } from "./block";
import { dominantTag, groupByTag, type TagGroup } from "./group";
import { HeadingPicker, NO_HEADING_LABEL } from "./HeadingPicker";
import {
  COLUMN_GAP,
  COLUMN_HEIGHT,
  FONT_STEP_PT,
  MAX_FONT_PT,
  MIN_FONT_PT,
  PAGE_HEIGHT,
  PAGE_MARGIN,
  PAGE_WIDTH,
  PIXELS_PER_INCH,
  SIDES,
  chooseLayout,
  columnWidth,
  type SheetLayout,
} from "./layout";
import { fitDisplayMaths, MathText } from "./MathText";
import { packColumns, type ColumnEntry } from "./pack";
import type { HeadingOverride } from "./sheetSettings";
import { withPreferredTags } from "./tags";

interface Measurements {
  layout: SheetLayout;
  /** Each block's height in pixels at the layout's font size and column width. */
  blockHeights: Map<string, number>;
  headingHeight: number;
}

/** The block whose heading is being chosen, and where its picker sits inside the sheet area. */
interface Picking {
  blockId: string;
  top: number;
  left: number;
}

/** Wide enough for a row of tags; the picker is kept this far from the sheet area's right edge. */
const PICKER_WIDTH_PX = 320;

interface SheetScreenProps {
  blocks: Block[];
  /** The headings the user chose, by block id. */
  headingOverrides: Record<string, HeadingOverride>;
  /** `undefined` puts the block back under its automatic heading. */
  onHeadingOverrideChange: (blockId: string, override: HeadingOverride | undefined) => void;
  /** Takes a block off the sheet until the next build. */
  onTakeOff: (blockId: string) => void;
  /** The font size the user set, or null to let the sheet size itself. */
  manualFontSize: number | null;
  onManualFontSizeChange: (fontSize: number | null) => void;
  onOpenLibrary: () => void;
}

/**
 * The sheet tab: every block grouped by tag and packed into columns on each
 * side of a letter page, ready to print. Blocks are first drawn hidden at each
 * candidate layout's column width and font size to measure their heights; the
 * chosen layout is then packed.
 */
export function SheetScreen({
  blocks,
  headingOverrides,
  onHeadingOverrideChange,
  onTakeOff,
  manualFontSize,
  onManualFontSizeChange,
  onOpenLibrary,
}: SheetScreenProps) {
  const groups = useMemo(() => groupByTag(blocks, headingOverrides), [blocks, headingOverrides]);
  const measureRef = useRef<HTMLDivElement>(null);
  const pagesRef = useRef<HTMLDivElement>(null);
  const areaRef = useRef<HTMLDivElement>(null);
  const [picking, setPicking] = useState<Picking | null>(null);
  const [lastChange, setLastChange] = useState<string | null>(null);
  const [measurements, setMeasurements] = useState<Measurements | null>(null);
  const [fontLoads, setFontLoads] = useState(0);

  // KaTeX's fonts load only once maths that uses them is drawn, which changes heights.
  useEffect(() => {
    const remeasure = () => setFontLoads((count) => count + 1);
    document.fonts.addEventListener("loadingdone", remeasure);
    return () => document.fonts.removeEventListener("loadingdone", remeasure);
  }, []);

  // Runs after the hidden copies are drawn but before the screen updates, so no wrong layout flashes.
  // Each candidate layout is measured by resizing the hidden copy, which the browser lays out at once.
  useLayoutEffect(() => {
    const container = measureRef.current;
    if (container === null) return;
    const measureAt = (layout: SheetLayout): Measurements => {
      container.style.fontSize = `${layout.fontSize}pt`;
      container.style.width = `${columnWidth(layout)}in`;
      fitDisplayMaths(container);
      const blockHeights = new Map<string, number>();
      for (const element of container.querySelectorAll<HTMLElement>("[data-block-id]")) {
        blockHeights.set(element.dataset.blockId ?? "", element.getBoundingClientRect().height);
      }
      const heading = container.querySelector<HTMLElement>("[data-heading]");
      return { layout, blockHeights, headingHeight: heading?.getBoundingClientRect().height ?? 0 };
    };
    const fitsOnFirstSide = (layout: SheetLayout) =>
      packMeasured(groups, measureAt(layout), layout.columnsPerSide).overflow.length === 0;
    setMeasurements(measureAt(chooseLayout(fitsOnFirstSide, manualFontSize)));
  }, [groups, manualFontSize, fontLoads]);

  // The pages are drawn at the measured layout, so their wide formulas are shrunk the same way.
  useLayoutEffect(() => {
    if (pagesRef.current !== null) fitDisplayMaths(pagesRef.current);
  }, [measurements]);

  const layout = measurements?.layout;
  const packing =
    measurements && packMeasured(groups, measurements, measurements.layout.columnsPerSide * SIDES);
  const totalSpace = layout ? COLUMN_HEIGHT * PIXELS_PER_INCH * layout.columnsPerSide * SIDES : 1;
  const usedSpace = packing ? packing.usedHeights.reduce((sum, height) => sum + height, 0) : 0;
  const fontSize = layout?.fontSize ?? manualFontSize;

  function changeFontSize(delta: number) {
    if (fontSize === null) return;
    onManualFontSizeChange(Math.min(MAX_FONT_PT, Math.max(MIN_FONT_PT, fontSize + delta)));
  }

  /** Opens the heading picker just below the block that was clicked. */
  function startPicking(block: Block, element: HTMLElement) {
    const area = areaRef.current;
    if (area === null) return;
    const areaBox = area.getBoundingClientRect();
    const blockBox = element.getBoundingClientRect();
    const left = blockBox.left - areaBox.left + area.scrollLeft;
    setPicking({
      blockId: block.id,
      top: blockBox.bottom - areaBox.top + area.scrollTop,
      left: Math.max(0, Math.min(left, area.scrollWidth - PICKER_WIDTH_PX)),
    });
  }

  function chooseHeading(block: Block, override: HeadingOverride | undefined) {
    onHeadingOverrideChange(block.id, override);
    setPicking(null);
    const title = `"${block.title || "(untitled)"}"`;
    // Named from the new grouping, since a typed heading may join one spelled differently.
    const regrouped = groupByTag(blocks, { ...headingOverrides, [block.id]: override ?? null });
    const heading = regrouped.find((group) => group.blocks.some((b) => b.id === block.id))?.tag;
    setLastChange(
      override === undefined
        ? `${title} is back under its automatic heading.`
        : heading
          ? `${title} is now under ${heading}.`
          : `${title} now has no heading, and sits under ${NO_HEADING_LABEL} at the end.`,
    );
  }

  function takeOff(block: Block) {
    onTakeOff(block.id);
    setPicking(null);
    setLastChange(
      `"${block.title || "(untitled)"}" is off the sheet until you rebuild; it's in the cut list below.`,
    );
  }

  // The picker shows tags in the spelling the sheet uses, and what the automatic rule would pick.
  const pickedBlock = useMemo(() => {
    if (picking === null) return null;
    const merged = withPreferredTags(blocks);
    const block = merged.find((candidate) => candidate.id === picking.blockId);
    return block ? { block, automaticHeading: dominantTag(block, merged) } : null;
  }, [picking, blocks]);

  if (blocks.length === 0) {
    return (
      <div className="empty">
        <p>There's nothing to put on the sheet yet.</p>
        <p className="hint">Add some blocks to your library, and they'll be laid out here.</p>
        <button className="primary" onClick={onOpenLibrary}>
          Go to the library
        </button>
      </div>
    );
  }

  return (
    <section className="sheet-screen" aria-label="Sheet">
      <div className="sheet-controls">
        <div className="font-size" role="group" aria-label="Font size">
          <span>Font size</span>
          <button
            onClick={() => changeFontSize(-FONT_STEP_PT)}
            disabled={fontSize === null || fontSize <= MIN_FONT_PT}
            aria-label="Smaller text"
          >
            −
          </button>
          <span className="font-size-value" aria-live="polite">
            {fontSize === null ? "…" : `${fontSize} pt`}
          </span>
          <button
            onClick={() => changeFontSize(FONT_STEP_PT)}
            disabled={fontSize === null || fontSize >= MAX_FONT_PT}
            aria-label="Larger text"
          >
            +
          </button>
          {manualFontSize === null ? (
            <span className="font-size-mode">Auto</span>
          ) : (
            <button onClick={() => onManualFontSizeChange(null)}>Back to auto</button>
          )}
        </div>
        {packing && (
          <p className="sheet-stats">
            {Math.round((100 * usedSpace) / totalSpace)}% of the space used
            {packing.overflow.length > 0 && ` · ${packing.overflow.length} didn't fit`}
          </p>
        )}
        <button className="primary" onClick={() => window.print()}>
          Print or save as PDF
        </button>
      </div>
      <p className="hint sheet-print-hint">
        Click a block to change the heading it sits under, or to take it off the sheet. In the print
        dialog, choose "Save as PDF" to get a file, and turn off headers and footers.
      </p>
      <p className="sheet-change" aria-live="polite">
        {lastChange}
      </p>

      <div
        className="sheet-area"
        ref={areaRef}
        style={layout && { fontSize: `${layout.fontSize}pt` }}
      >
        <div ref={pagesRef}>
          {packing &&
            layout &&
            Array.from({ length: SIDES }, (_, side) => (
              <div key={side} className="sheet-side">
                <p className="sheet-side-label">Side {side + 1}</p>
                <div className="sheet-page" style={pageStyle(layout)}>
                  {Array.from({ length: layout.columnsPerSide }, (_, index) => (
                    <SheetColumn
                      key={index}
                      entries={packing.columns[side * layout.columnsPerSide + index] ?? []}
                      pickingBlockId={picking?.blockId ?? null}
                      onPick={startPicking}
                    />
                  ))}
                </div>
              </div>
            ))}
        </div>

        {picking && pickedBlock && (
          <HeadingPicker
            key={picking.blockId}
            block={pickedBlock.block}
            automaticHeading={pickedBlock.automaticHeading}
            override={headingOverrides[picking.blockId]}
            style={{ top: picking.top, left: picking.left, width: PICKER_WIDTH_PX }}
            onChoose={(override) => chooseHeading(pickedBlock.block, override)}
            onTakeOff={() => takeOff(pickedBlock.block)}
            onClose={() => setPicking(null)}
          />
        )}

        <div className="sheet-measure" ref={measureRef} aria-hidden="true">
          <h3 className="sheet-heading" data-heading>
            Heading
          </h3>
          {blocks.map((block) => (
            <div key={block.id} data-block-id={block.id}>
              <SheetBlock block={block} />
            </div>
          ))}
        </div>
      </div>

      {packing && packing.overflow.length > 0 && (
        <section className="overflow" aria-label="Didn't fit">
          <h2>Didn't fit ({packing.overflow.length})</h2>
          <ul>
            {packing.overflow.map(({ block, reason }) => (
              <li key={block.id}>
                <span className="block-title">{block.title || "(untitled)"}</span>
                <span className="hint"> — {reason}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </section>
  );
}

function packMeasured(groups: TagGroup[], measurements: Measurements, columnCount: number) {
  return packColumns(
    groups,
    (block) => measurements.blockHeights.get(block.id) ?? 0,
    measurements.headingHeight,
    COLUMN_HEIGHT * PIXELS_PER_INCH,
    columnCount,
  );
}

/** A page with the layout's columns, centred across it when they don't fill it. */
function pageStyle(layout: SheetLayout): CSSProperties & { "--column-gap": string } {
  return {
    // Read by the CSS that draws the line between columns.
    "--column-gap": `${COLUMN_GAP}in`,
    width: `${PAGE_WIDTH}in`,
    height: `${PAGE_HEIGHT}in`,
    padding: `${PAGE_MARGIN}in`,
    gridTemplateColumns: `repeat(${layout.columnsPerSide}, ${columnWidth(layout)}in)`,
    columnGap: `${COLUMN_GAP}in`,
    justifyContent: "center",
  };
}

interface SheetColumnProps {
  entries: ColumnEntry[];
  /** The block whose heading picker is open, if any. */
  pickingBlockId: string | null;
  onPick: (block: Block, element: HTMLElement) => void;
}

function SheetColumn({ entries, pickingBlockId, onPick }: SheetColumnProps) {
  return (
    <div className="sheet-column">
      {entries.map((entry) =>
        entry.kind === "heading" ? (
          <h3 key={`heading-${entry.tag}`} className="sheet-heading">
            {entry.tag ?? NO_HEADING_LABEL}
          </h3>
        ) : (
          <SheetBlock
            key={entry.block.id}
            block={entry.block}
            isPicking={entry.block.id === pickingBlockId}
            onPick={onPick}
          />
        ),
      )}
    </div>
  );
}

interface SheetBlockProps {
  block: Block;
  isPicking?: boolean;
  /** Given for blocks on the pages, which open the heading picker; the hidden measuring copies don't. */
  onPick?: (block: Block, element: HTMLElement) => void;
}

/** A block as printed: its title in bold, run into the start of its body to save a line. */
export function SheetBlock({ block, isPicking = false, onPick }: SheetBlockProps) {
  const content = (
    <>
      <strong>{block.title || "(untitled)"}</strong> <MathText text={block.body} fitWidth />
    </>
  );
  if (!onPick) return <div className="sheet-block">{content}</div>;
  return (
    <div
      className="sheet-block sheet-block-pickable"
      role="button"
      tabIndex={0}
      aria-label={`Change the heading of ${block.title || "(untitled)"}`}
      aria-expanded={isPicking}
      onClick={(event) => onPick(block, event.currentTarget)}
      onKeyDown={(event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        onPick(block, event.currentTarget);
      }}
    >
      {content}
    </div>
  );
}
