import { describe, expect, it } from "vitest";
import {
  appendView,
  editDistance,
  IDLE_LIMIT_MS,
  isRealView,
  loadViewLog,
  parseViewLog,
  sightingEntry,
  ViewClock,
  type ViewEntry,
} from "./viewLog";

function fakeStore() {
  const items = new Map<string, string>();
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
  };
}

const SECOND = 1000;
const MINUTE = 60 * SECOND;

function entry(changes: Partial<ViewEntry> = {}): ViewEntry {
  return {
    blockId: "a",
    openedAt: 0,
    closedAt: 30 * SECOND,
    visibleMs: 30 * SECOND,
    activeMs: 30 * SECOND,
    created: false,
    lengthBefore: 100,
    editDistance: 0,
    changed: [],
    ...changes,
  };
}

describe("editDistance", () => {
  it("is 0 for unchanged text", () => {
    expect(editDistance("ring", "ring")).toBe(0);
  });

  it("counts a one-letter typo fix as 1", () => {
    expect(editDistance("commutatve ring", "commutative ring")).toBe(1);
    expect(editDistance("a < b", "a ≤ b")).toBe(1);
  });

  it("counts everything typed into an empty block", () => {
    expect(editDistance("", "Ideal")).toBe(5);
  });

  it("counts a rewrite as many changes", () => {
    expect(editDistance("for all x", "there exists y")).toBeGreaterThan(8);
  });
});

describe("ViewClock", () => {
  it("counts the whole view when the block stays in view and the user keeps reading", () => {
    const clock = new ViewClock(0, true);
    clock.input(20 * SECOND);
    expect(clock.finish(30 * SECOND)).toEqual({ visibleMs: 30 * SECOND, activeMs: 30 * SECOND });
  });

  it("leaves out time spent in another browser tab", () => {
    const clock = new ViewClock(0, true);
    clock.setVisible(false, 10 * SECOND);
    clock.setVisible(true, 70 * SECOND);
    expect(clock.finish(90 * SECOND)).toEqual({ visibleMs: 30 * SECOND, activeMs: 30 * SECOND });
  });

  it("stops counting active time after the idle limit, but keeps counting visible time", () => {
    const clock = new ViewClock(0, true);
    expect(clock.finish(10 * MINUTE)).toEqual({
      visibleMs: 10 * MINUTE,
      activeMs: IDLE_LIMIT_MS,
    });
  });

  it("counts active time again once the user comes back", () => {
    const clock = new ViewClock(0, true);
    clock.input(10 * MINUTE);
    expect(clock.finish(11 * MINUTE).activeMs).toBe(IDLE_LIMIT_MS + MINUTE);
  });

  it("counts nothing while the library is hidden from the start", () => {
    const clock = new ViewClock(0, false);
    clock.input(MINUTE);
    expect(clock.finish(2 * MINUTE)).toEqual({ visibleMs: 0, activeMs: 0 });
  });
});

describe("isRealView", () => {
  it("drops an instant open and close that changed nothing", () => {
    expect(isRealView(entry({ visibleMs: 2, activeMs: 2 }))).toBe(false);
  });

  it("keeps a short view that changed something", () => {
    expect(isRealView(entry({ visibleMs: 2, editDistance: 1 }))).toBe(true);
    expect(isRealView(entry({ visibleMs: 2, changed: ["trippedUp"] }))).toBe(true);
  });

  it("keeps a normal view", () => {
    expect(isRealView(entry())).toBe(true);
  });
});

describe("the saved log", () => {
  it("starts empty", () => {
    expect(loadViewLog(fakeStore())).toEqual([]);
  });

  it("adds entries in order and reads them back", () => {
    const store = fakeStore();
    appendView(entry({ blockId: "a" }), store);
    appendView(entry({ blockId: "b", created: true, changed: ["tags"] }), store);
    expect(loadViewLog(store).map((view) => [view.blockId, view.created, view.changed])).toEqual([
      ["a", false, []],
      ["b", true, ["tags"]],
    ]);
  });

  it("drops unreadable entries and keeps the rest", () => {
    const raw = JSON.stringify([entry(), { blockId: 7 }, "nope", entry({ blockId: "b" })]);
    expect(parseViewLog(raw).map((view) => view.blockId)).toEqual(["a", "b"]);
  });

  it("reads sightings back as sightings, and views as views", () => {
    const store = fakeStore();
    appendView(entry({ blockId: "a" }), store);
    appendView(sightingEntry("b", 0, 1200), store);
    expect(loadViewLog(store).map((view) => [view.blockId, view.seenInReview])).toEqual([
      ["a", undefined],
      ["b", true],
    ]);
  });

  it("gives an empty log for text that isn't a list", () => {
    expect(parseViewLog("not json")).toEqual([]);
    expect(parseViewLog('{"a": 1}')).toEqual([]);
  });
});
