import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import type { Block } from "./block";
import { columnWidth, type SheetLayout } from "./layout";
import { fitDisplayMaths } from "./MathText";
import { SheetBlock } from "./SheetScreen";

/** Heights in pixels, as drawn on the sheet at one layout. */
export interface BlockMeasurements {
  blockHeights: Map<string, number>;
  headingHeight: number;
}

/**
 * Draws the blocks off-screen exactly as the sheet does, at the layout's column
 * width and font size, and measures them. Used by Build, which must know every
 * candidate's height before choosing, while the Sheet tab only draws what was built.
 */
export function measureBlocks(blocks: Block[], layout: SheetLayout): BlockMeasurements {
  const area = document.createElement("div");
  area.className = "sheet-area";
  area.style.fontSize = `${layout.fontSize}pt`;
  const container = document.createElement("div");
  container.className = "sheet-measure";
  container.style.fontSize = `${layout.fontSize}pt`;
  container.style.width = `${columnWidth(layout)}in`;
  area.append(container);
  document.body.append(area);
  const root = createRoot(container);
  try {
    // Drawn synchronously, so the heights can be read straight away.
    flushSync(() =>
      root.render(
        <>
          <h3 className="sheet-heading" data-heading>
            Heading
          </h3>
          {blocks.map((block) => (
            <div key={block.id} data-block-id={block.id}>
              <SheetBlock block={block} />
            </div>
          ))}
        </>,
      ),
    );
    fitDisplayMaths(container);
    const blockHeights = new Map<string, number>();
    for (const element of container.querySelectorAll<HTMLElement>("[data-block-id]")) {
      blockHeights.set(element.dataset.blockId ?? "", element.getBoundingClientRect().height);
    }
    const heading = container.querySelector<HTMLElement>("[data-heading]");
    return { blockHeights, headingHeight: heading?.getBoundingClientRect().height ?? 0 };
  } finally {
    root.unmount();
    area.remove();
  }
}
