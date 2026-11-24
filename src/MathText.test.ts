// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { typeset } from "./MathText";

/** Typesets `text` and returns, for each inline formula, the text that follows it on the same unbreakable unit. */
function punctuationGluedToMaths(text: string): string[] {
  const container = document.createElement("div");
  typeset(container, text);
  return [...container.querySelectorAll(".math-nowrap")].map((glued) => {
    expect(glued.querySelector(".katex")).not.toBeNull();
    return glued.lastChild?.textContent ?? "";
  });
}

describe("typeset", () => {
  // From Madhav's ring definition: a comma wrapped onto the next line on its own,
  // which on the printed sheet looked like a stray mark and a broken left edge.
  it("keeps a comma after inline maths with the maths, so a line can't start with it", () => {
    expect(punctuationGluedToMaths("identity $0$, inverses $-a$, commutative.")).toEqual([
      ",",
      ",",
    ]);
  });

  it("glues other closing punctuation, leaving the text after it in place", () => {
    const container = document.createElement("div");
    typeset(container, "With a $1$: unital ring, $R$.");
    expect(punctuationGluedToMaths("With a $1$: unital ring, $R$.")).toEqual([":", "."]);
    expect(container.textContent).toContain(": unital ring, ");
  });

  it("leaves maths followed by a space or a word alone", () => {
    expect(punctuationGluedToMaths("Let $U$ and $W$ be subspaces")).toEqual([]);
  });

  it("leaves display maths alone", () => {
    expect(punctuationGluedToMaths("Then $$\\dim U$$, so")).toEqual([]);
  });
});
