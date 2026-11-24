import type { Block } from "./block";

/** A block the selection may choose, with its value for this sheet and its height on the page. */
export interface Candidate {
  block: Block;
  value: number;
  height: number;
}

/**
 * True if these blocks, all together, fit on the sheet. The caller groups and
 * packs them with the real packer, so headings and wasted column ends count.
 */
export type FitTest = (blocks: Block[]) => boolean;

export interface SelectOptions {
  fits: FitTest;
  /** The heading a block would sit under, for counting a heading line when its group starts. */
  headingOf: (block: Block) => string | null;
  headingHeight: number;
  /** The whole sheet's column height added up; a choice taller than this can't fit, so it isn't packed. */
  capacity: number;
  /**
   * Try make-room moves when no swap helps (see `makeRoomMove`); on unless set to
   * false. Chosen by Madhav on 2026-11-23 after the evaluation showed it halves
   * the worst gaps on uneven block heights; false is for comparing without it.
   */
  makeRoom?: boolean;
}

export type CutReason =
  /** Doesn't fit on the sheet even alone. */
  | "too tall"
  /** Flagged "trips me up", but the flagged blocks alone don't fit, and this one is worth less. */
  | "flagged overflow"
  /** Kept blocks are worth more for the space they take. */
  | "lower value";

export interface Selection {
  /** Ids of the chosen blocks. */
  chosen: string[];
  cut: { blockId: string; reason: CutReason }[];
}

const total = (candidates: Candidate[], key: "value" | "height") =>
  candidates.reduce((sum, candidate) => sum + candidate[key], 0);

const blocksOf = (candidates: Candidate[]) => candidates.map((candidate) => candidate.block);

/**
 * Greedy by value per unit height. Each step takes the remaining block with the
 * highest value ÷ (height + a heading line if its group isn't on the sheet yet),
 * and keeps it if the real packer says everything still fits. Each block is
 * tried once. `fixed` blocks are already on the sheet and stay.
 */
export function greedySelect(
  candidates: Candidate[],
  fixed: Candidate[],
  options: SelectOptions,
): Candidate[] {
  const chosen: Candidate[] = [];
  const startedGroups = new Set(fixed.map((candidate) => options.headingOf(candidate.block)));
  const remaining = [...candidates];
  while (remaining.length > 0) {
    let bestIndex = 0;
    let bestRatio = -Infinity;
    remaining.forEach((candidate, index) => {
      const heading = startedGroups.has(options.headingOf(candidate.block))
        ? 0
        : options.headingHeight;
      const ratio = candidate.value / Math.max(candidate.height + heading, Number.EPSILON);
      if (ratio > bestRatio) {
        bestRatio = ratio;
        bestIndex = index;
      }
    });
    const [next] = remaining.splice(bestIndex, 1);
    if (options.fits(blocksOf([...fixed, ...chosen, next]))) {
      chosen.push(next);
      startedGroups.add(options.headingOf(next.block));
    }
  }
  return chosen;
}

interface Move {
  out: Candidate[];
  in: Candidate[];
  gain: number;
}

/** How many of the most promising moves are packed in each round before giving up. */
const FIT_CHECKS_PER_ROUND = 300;
/** Keeps the list of possible moves small on big libraries; only the best are tried anyway. */
const MOVES_KEPT = 1000;
/** How many blocks beyond those needed by height a make-room move removes before giving up on a block. */
const MAKE_ROOM_EXTRA = 2;

/**
 * Improves a choice by swaps, in both directions: one chosen block for one or
 * two left out, two chosen for one left out, or a left-out block added to free
 * space. Moves that don't raise the total value or can't fit by height alone are
 * skipped without packing; the rest are packed best gain first, and the first
 * that fits is made. Stops when no move helps. `fixed` blocks are never removed.
 */
export function improveByLocalSearch(
  candidates: Candidate[],
  chosen: Candidate[],
  fixed: Candidate[],
  options: SelectOptions,
): Candidate[] {
  let current = [...chosen];
  for (;;) {
    const inChoice = new Set(current);
    const outside = candidates.filter((candidate) => !inChoice.has(candidate));
    const freeHeight = options.capacity - total(fixed, "height") - total(current, "height");
    const moves = possibleMoves(current, outside, freeHeight);
    const move = moves.find((candidateMove, index) => {
      if (index >= FIT_CHECKS_PER_ROUND) return false;
      const removed = new Set(candidateMove.out);
      const next = [...current.filter((c) => !removed.has(c)), ...candidateMove.in];
      return options.fits(blocksOf([...fixed, ...next]));
    });
    if (move !== undefined) {
      const removed = new Set(move.out);
      current = [...current.filter((c) => !removed.has(c)), ...move.in];
      continue;
    }
    const roomMade =
      options.makeRoom !== false ? makeRoomMove(current, outside, fixed, options) : undefined;
    if (roomMade === undefined) return current;
    current = roomMade;
  }
}

/**
 * Makes room for one left-out block by removing as many chosen blocks as it
 * takes: those worth least for their height go first, until the left-out block
 * would fit by height; if the packer still says no (headings, column ends), up to
 * `MAKE_ROOM_EXTRA` more are removed. Left-out blocks are tried most valuable
 * first. Returns the first new choice that fits and is worth more, if any.
 */
function makeRoomMove(
  current: Candidate[],
  outside: Candidate[],
  fixed: Candidate[],
  options: SelectOptions,
): Candidate[] | undefined {
  const worstFirst = [...current].sort((a, b) => a.value / a.height - b.value / b.height);
  const usedHeight = total(fixed, "height") + total(current, "height");
  let fitChecks = 0;
  for (const added of [...outside].sort((a, b) => b.value - a.value)) {
    let needed = 0;
    let freed = 0;
    while (needed < worstFirst.length && usedHeight - freed + added.height > options.capacity) {
      freed += worstFirst[needed].height;
      needed++;
    }
    if (usedHeight - freed + added.height > options.capacity) continue;
    for (
      let count = needed;
      count <= Math.min(needed + MAKE_ROOM_EXTRA, worstFirst.length);
      count++
    ) {
      const removed = worstFirst.slice(0, count);
      if (added.value - total(removed, "value") <= 1e-12) break;
      if (fitChecks++ >= FIT_CHECKS_PER_ROUND) return undefined;
      const removedSet = new Set(removed);
      const next = [...current.filter((c) => !removedSet.has(c)), added];
      if (options.fits(blocksOf([...fixed, ...next]))) return next;
    }
  }
  return undefined;
}

function possibleMoves(current: Candidate[], outside: Candidate[], freeHeight: number): Move[] {
  let moves: Move[] = [];
  const consider = (out: Candidate[], into: Candidate[]) => {
    const gain = total(into, "value") - total(out, "value");
    if (gain <= 1e-12) return;
    if (total(into, "height") - total(out, "height") > freeHeight) return;
    moves.push({ out, in: into, gain });
    if (moves.length > 5 * MOVES_KEPT) {
      moves.sort((a, b) => b.gain - a.gain);
      moves = moves.slice(0, MOVES_KEPT);
    }
  };
  for (const added of outside) consider([], [added]);
  for (const removed of current) {
    for (let i = 0; i < outside.length; i++) {
      consider([removed], [outside[i]]);
      for (let j = i + 1; j < outside.length; j++) consider([removed], [outside[i], outside[j]]);
    }
  }
  for (let i = 0; i < current.length; i++) {
    for (let j = i + 1; j < current.length; j++) {
      for (const added of outside) consider([current[i], current[j]], [added]);
    }
  }
  return moves.sort((a, b) => b.gain - a.gain);
}

/** Greedy, then local search. */
export function selectTier(
  candidates: Candidate[],
  fixed: Candidate[],
  options: SelectOptions,
): Candidate[] {
  return improveByLocalSearch(candidates, greedySelect(candidates, fixed, options), fixed, options);
}

/**
 * Chooses the blocks for a sheet. Blocks too tall to fit even alone are cut
 * first. Flagged ("trips me up") blocks are chosen first, as their own tier;
 * the rest then fill the space left, never pushing out a flagged block.
 */
export function selectBlocks(candidates: Candidate[], options: SelectOptions): Selection {
  const tooTall = candidates.filter((candidate) => !options.fits([candidate.block]));
  const usable = candidates.filter((candidate) => !tooTall.includes(candidate));
  const flagged = usable.filter((candidate) => candidate.block.trippedUp);
  const unflagged = usable.filter((candidate) => !candidate.block.trippedUp);
  const flaggedChosen = selectTier(flagged, [], options);
  const unflaggedChosen = selectTier(unflagged, flaggedChosen, options);

  const chosen = new Set([...flaggedChosen, ...unflaggedChosen]);
  const reasonFor = (candidate: Candidate): CutReason =>
    tooTall.includes(candidate)
      ? "too tall"
      : candidate.block.trippedUp
        ? "flagged overflow"
        : "lower value";
  return {
    chosen: candidates.filter((c) => chosen.has(c)).map((c) => c.block.id),
    cut: candidates
      .filter((candidate) => !chosen.has(candidate))
      .map((candidate) => ({ blockId: candidate.block.id, reason: reasonFor(candidate) })),
  };
}

/**
 * The best choice there is: tries every subset, packing only those worth more
 * than the best found so far. Exact, but 2^n subsets, so only for small n.
 */
export function bestSubset(candidates: Candidate[], fits: FitTest): Candidate[] {
  if (candidates.length > 20) throw new Error("bestSubset tries 2^n subsets; keep n at 20 or less");
  let best: Candidate[] = [];
  let bestValue = 0;
  for (let mask = 1; mask < 1 << candidates.length; mask++) {
    const subset = candidates.filter((_, index) => mask & (1 << index));
    const value = total(subset, "value");
    if (value > bestValue && fits(blocksOf(subset))) {
      best = subset;
      bestValue = value;
    }
  }
  return best;
}
