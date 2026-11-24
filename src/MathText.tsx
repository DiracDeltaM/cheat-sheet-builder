import renderMathInElement from "katex/contrib/auto-render";
import { useLayoutEffect, useRef } from "react";

// The standard LaTeX forms, so source pasted from notes or Overleaf works unchanged.
// "$$" must come before "$" so display maths isn't read as two empty inline formulas.
const ENVIRONMENTS = ["equation", "equation*", "align", "align*", "gather", "gather*"];
const DELIMITERS = [
  { left: "$$", right: "$$", display: true },
  { left: "\\[", right: "\\]", display: true },
  ...ENVIRONMENTS.map((name) => ({
    left: `\\begin{${name}}`,
    right: `\\end{${name}}`,
    display: true,
  })),
  { left: "$", right: "$", display: false },
  { left: "\\(", right: "\\)", display: false },
];

/** Space a shrunk formula leaves at each edge of its line, in ems of its own size. */
const DISPLAY_MARGIN_EM = 0.5;

/**
 * Shrinks each display formula inside `root` that is too wide for its line, so it ends
 * a little before the edge instead of touching the next column. KaTeX can't break
 * display maths across lines.
 */
export function fitDisplayMaths(root: HTMLElement) {
  for (const display of root.querySelectorAll<HTMLElement>(".katex-display")) {
    display.style.fontSize = "";
    const glyphs = display.querySelector(".katex-html");
    if (glyphs === null) continue;
    // The line is always full width, so measure the typeset glyphs themselves.
    const range = document.createRange();
    range.selectNodeContents(glyphs);
    const formulaWidth = range.getBoundingClientRect().width;
    const margin = DISPLAY_MARGIN_EM * parseFloat(getComputedStyle(display).fontSize);
    // Display maths is centred, so a margin on the right needs the same on the left.
    const available = display.clientWidth - 2 * margin;
    if (formulaWidth > available) {
      display.style.fontSize = `${available / formulaWidth}em`;
    }
  }
}

/** Punctuation that belongs at the end of the maths before it, never at the start of a line. */
const CLOSING_PUNCTUATION = /^[,.;:!?)\]]+/;

/** Replaces the contents of `container` with `text`, its maths typeset. */
export function typeset(container: HTMLElement, text: string) {
  container.textContent = text;
  renderMathInElement(container, { delimiters: DELIMITERS, throwOnError: false });
  gluePunctuationToMaths(container);
}

/**
 * Browsers may break a line right after a typeset formula, even before a comma, which
 * leaves the comma starting the next line. Wraps each inline formula and the punctuation
 * after it in one span that the line can't break inside, so such a formula no longer
 * breaks after its own `=` signs either.
 */
function gluePunctuationToMaths(container: HTMLElement) {
  for (const katex of container.querySelectorAll(".katex")) {
    // Auto-render puts each formula in a plain span; display maths sits in .katex-display.
    const formula = katex.parentElement;
    if (formula === null || formula.classList.contains("katex-display")) continue;
    const after = formula.nextSibling;
    if (after?.nodeType !== Node.TEXT_NODE) continue;
    const punctuation = CLOSING_PUNCTUATION.exec(after.textContent ?? "")?.[0];
    if (punctuation === undefined) continue;
    after.textContent = (after.textContent ?? "").slice(punctuation.length);
    const glued = document.createElement("span");
    glued.className = "math-nowrap";
    formula.replaceWith(glued);
    glued.append(formula, punctuation);
  }
}

/**
 * Shows plain text with the maths between dollar signs typeset. Bad LaTeX is shown in red, not thrown.
 * With `fitWidth`, display formulas too wide for the line are shrunk as soon as they are typeset.
 */
export function MathText({ text, fitWidth = false }: { text: string; fitWidth?: boolean }) {
  const containerRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (container === null) return;
    typeset(container, text);
    // Fitting here, not only in the parent, keeps every fresh typesetting fitted
    // (StrictMode, for one, typesets a newly mounted block twice).
    if (fitWidth) fitDisplayMaths(container);
  }, [text, fitWidth]);

  return <div className="math-text" ref={containerRef} />;
}
