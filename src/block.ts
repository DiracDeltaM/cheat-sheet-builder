/** What a block is. A closed set, so `switch` statements over it are checked for exhaustiveness. */
export type BlockKind = "definition" | "theorem" | "problem" | "technique" | "other";

export const BLOCK_KINDS: readonly BlockKind[] = [
  "definition",
  "theorem",
  "problem",
  "technique",
  "other",
];

/**
 * One entry in the library. Stores only facts about the block itself;
 * how much it matters for a particular exam is decided when that sheet is built.
 */
export interface Block {
  id: string;
  title: string;
  /** Plain text with maths in `$...$` (inline) or `$$...$$` (display), rendered with KaTeX. */
  body: string;
  kind: BlockKind;
  /** Free-form and open-ended, e.g. "induction", "unit 3". */
  tags: string[];
  /** True if this keeps tripping the student up. */
  trippedUp: boolean;
  /** Milliseconds since the Unix epoch. */
  createdAt: number;
  updatedAt: number;
}

/** A new, empty block, stamped with the current time. */
export function createBlock(): Block {
  const now = Date.now();
  return {
    id: crypto.randomUUID(),
    title: "",
    body: "",
    kind: "definition",
    tags: [],
    trippedUp: false,
    createdAt: now,
    updatedAt: now,
  };
}
