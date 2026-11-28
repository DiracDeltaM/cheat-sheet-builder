import { describe, expect, it } from "vitest";
import type { Block } from "./block";
import { burstsOf, daysBeforeExam, fade, isMeaningfulEdit, valueOf, VALUE_MODEL } from "./value";
import { sightingEntry, type ViewEntry } from "./viewLog";

const EXAM = "2026-12-05";
/** Long after every view below, so nothing is excluded by the build time. */
const BUILT = new Date(2026, 11, 5, 23).getTime();
const SECOND = 1000;

/** Noon, `days` before the exam day, in local time. */
function dayBefore(days: number, hour = 12): number {
  return new Date(2026, 11, 5 - days, hour).getTime();
}

function view(changes: Partial<ViewEntry> = {}): ViewEntry {
  const openedAt = changes.openedAt ?? dayBefore(1);
  const activeMs = changes.activeMs ?? 20 * SECOND;
  return {
    blockId: "a",
    openedAt,
    closedAt: openedAt + activeMs,
    visibleMs: activeMs,
    activeMs,
    created: false,
    lengthBefore: 200,
    editDistance: 0,
    changed: [],
    ...changes,
  };
}

function block(changes: Partial<Block> = {}): Block {
  return {
    id: "a",
    title: "Lagrange's theorem",
    body: "",
    kind: "theorem",
    tags: [],
    trippedUp: false,
    createdAt: 0,
    updatedAt: 0,
    ...changes,
  };
}

describe("days and fade", () => {
  it("counts calendar days to the exam, whatever the time of day", () => {
    expect(daysBeforeExam(new Date(2026, 11, 5, 8).getTime(), EXAM)).toBe(0);
    expect(daysBeforeExam(new Date(2026, 11, 4, 23, 50).getTime(), EXAM)).toBe(1);
    expect(daysBeforeExam(new Date(2026, 10, 14, 0, 10).getTime(), EXAM)).toBe(21);
  });

  it("fades steeply at first, then flattens (3 and 6 weeks out look alike)", () => {
    expect(fade(0)).toBe(1);
    expect(fade(1)).toBeCloseTo(0.758, 3);
    expect(fade(21) / fade(42)).toBeCloseTo(1.31, 2);
  });
});

describe("isMeaningfulEdit", () => {
  it("treats a typo fix as not meaningful", () => {
    expect(isMeaningfulEdit(view({ editDistance: 1 }))).toBe(false);
    expect(isMeaningfulEdit(view({ editDistance: 3 }))).toBe(false);
  });

  it("needs both more than 3 characters and more than 5% of the block", () => {
    expect(isMeaningfulEdit(view({ lengthBefore: 200, editDistance: 10 }))).toBe(false);
    expect(isMeaningfulEdit(view({ lengthBefore: 200, editDistance: 11 }))).toBe(true);
    expect(isMeaningfulEdit(view({ lengthBefore: 20, editDistance: 4 }))).toBe(true);
  });
});

describe("burstsOf", () => {
  it("gives a single normal view (a refresh) a burst of size 0", () => {
    expect(burstsOf("a", [view()], EXAM, BUILT)).toMatchObject([{ opens: 1, size: 0 }]);
  });

  it("counts each open beyond the first on the same day", () => {
    const views = [
      view(),
      view({ openedAt: dayBefore(1, 14) }),
      view({ openedAt: dayBefore(1, 20) }),
    ];
    expect(burstsOf("a", views, EXAM, BUILT)).toMatchObject([{ opens: 3, size: 2 }]);
  });

  it("counts one long struggle like a burst: half a point per minute beyond 90 s", () => {
    const [burst] = burstsOf("a", [view({ activeMs: 5 * 60 * SECOND })], EXAM, BUILT);
    expect(burst.size).toBeCloseTo(1.75);
  });

  it("keeps different days apart, oldest first", () => {
    const views = [view({ openedAt: dayBefore(1) }), view({ openedAt: dayBefore(9) })];
    expect(burstsOf("a", views, EXAM, BUILT).map((burst) => burst.daysBeforeExam)).toEqual([9, 1]);
  });

  it("ignores the writing sitting, misclicks, views after the build or the exam, and other blocks", () => {
    const views = [
      view({ created: true, activeMs: 10 * 60 * SECOND }),
      view({ activeMs: 1 * SECOND }),
      view({ openedAt: dayBefore(-1) }),
      view({ blockId: "b" }),
    ];
    expect(burstsOf("a", views, EXAM, BUILT)).toEqual([]);
    expect(burstsOf("a", [view({ openedAt: dayBefore(1) })], EXAM, dayBefore(2))).toEqual([]);
  });

  it("counts a short view that made a meaningful edit, and adds the edit", () => {
    const quickRewrite = view({ activeMs: 1 * SECOND, editDistance: 40 });
    expect(burstsOf("a", [quickRewrite], EXAM, BUILT)).toMatchObject([
      { opens: 1, meaningfulEdits: 1, size: 1 },
    ]);
  });
});

describe("valueOf", () => {
  it("gives an untouched block the 'unknown' spike", () => {
    const result = valueOf(block({ kind: "definition" }), "normal", [], EXAM, BUILT);
    expect(result.unknown).toBe(true);
    expect(result.score).toBeCloseTo(1.0);
    expect(result.forget).toBeCloseTo(0.632, 3);
  });

  it("matches the worked example: a theorem opened three times yesterday", () => {
    const views = [
      view(),
      view({ openedAt: dayBefore(1, 14) }),
      view({ openedAt: dayBefore(1, 20) }),
    ];
    const result = valueOf(block(), "normal", views, EXAM, BUILT);
    expect(result.score).toBeCloseTo(2.116, 2);
    expect(result.forget).toBeCloseTo(0.88, 2);
  });

  it("ranks a refreshed block below an untouched one, and a burst above both", () => {
    const refreshed = valueOf(block(), "normal", [view()], EXAM, BUILT).value;
    const untouched = valueOf(block(), "normal", [], EXAM, BUILT).value;
    const burst = valueOf(
      block(),
      "normal",
      [view(), view({ openedAt: dayBefore(1, 15) })],
      EXAM,
      BUILT,
    ).value;
    expect(refreshed).toBeLessThan(untouched);
    expect(untouched).toBeLessThan(burst);
  });

  it("orders kinds problem > technique > other > theorem > definition, all else equal", () => {
    const kinds = ["problem", "technique", "other", "theorem", "definition"] as const;
    const values = kinds.map((kind) => valueOf(block({ kind }), "normal", [], EXAM, BUILT).value);
    expect([...values].sort((x, y) => y - x)).toEqual(values);
  });

  it("scales by need: high is twice normal, low half", () => {
    const at = (need: "low" | "normal" | "high") => valueOf(block(), need, [], EXAM, BUILT).value;
    expect(at("high")).toBeCloseTo(2 * at("normal"));
    expect(at("low")).toBeCloseTo(0.5 * at("normal"));
  });

  it("keeps kind's whole spread smaller than one extra open from the week before", () => {
    const kindSpread = VALUE_MODEL.kind.problem - VALUE_MODEL.kind.definition;
    expect(kindSpread).toBeLessThan(VALUE_MODEL.perExtraOpen * fade(7));
  });
});

describe("seen in review", () => {
  const seen = sightingEntry("a", dayBefore(3), dayBefore(3) + 1500);

  it("reads a block seen in the review list, and never opened, as known", () => {
    const result = valueOf(block(), "normal", [seen], EXAM, BUILT);
    expect(result).toMatchObject({ unknown: false, skipped: true, spike: 0 });
    expect(result.value).toBeLessThan(valueOf(block(), "normal", [], EXAM, BUILT).value);
  });

  it("lets counted views decide when there are any", () => {
    const opened = [view(), view({ openedAt: dayBefore(1, 15) })];
    expect(valueOf(block(), "normal", [seen, ...opened], EXAM, BUILT)).toEqual(
      valueOf(block(), "normal", opened, EXAM, BUILT),
    );
  });

  it("ignores a sighting after the build, and a sighting of another block", () => {
    const after = valueOf(block(), "normal", [seen], EXAM, dayBefore(4));
    const other = valueOf(block(), "normal", [{ ...seen, blockId: "b" }], EXAM, BUILT);
    expect(after).toMatchObject({ unknown: true, skipped: false });
    expect(other).toMatchObject({ unknown: true, skipped: false });
  });

  it("never makes a burst, however long the row was on screen", () => {
    const long = sightingEntry("a", dayBefore(1), dayBefore(1) + 10 * 60 * SECOND);
    expect(burstsOf("a", [long], EXAM, BUILT)).toEqual([]);
  });
});
