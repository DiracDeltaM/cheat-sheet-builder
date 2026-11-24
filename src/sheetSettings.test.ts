import { describe, expect, it } from "vitest";
import {
  EMPTY_SHEET_SETTINGS,
  loadSheetSettings,
  parseSheetSettings,
  withHeadingOverride,
  withLibraryIds,
} from "./sheetSettings";

function fakeStore() {
  const items = new Map<string, string>();
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
  };
}

describe("parseSheetSettings", () => {
  it("gives empty settings when nothing is stored", () => {
    expect(parseSheetSettings(null)).toEqual(EMPTY_SHEET_SETTINGS);
  });

  it("gives empty settings for text that isn't the expected shape", () => {
    expect(parseSheetSettings("not json")).toEqual(EMPTY_SHEET_SETTINGS);
    expect(parseSheetSettings("[1, 2]")).toEqual(EMPTY_SHEET_SETTINGS);
    expect(parseSheetSettings('{"headingOverrides": "nope"}')).toEqual(EMPTY_SHEET_SETTINGS);
  });

  it("keeps headings and 'no heading', and drops anything else", () => {
    const raw = JSON.stringify({
      headingOverrides: { a: " Big O Notation ", b: null, c: 7, d: "   " },
    });
    expect(parseSheetSettings(raw).headingOverrides).toEqual({ a: "Big O Notation", b: null });
  });

  it("reads settings saved before libraries existed as drawing from all of them", () => {
    const raw = JSON.stringify({ headingOverrides: { a: "GCD" } });
    expect(parseSheetSettings(raw)).toEqual({ headingOverrides: { a: "GCD" }, libraryIds: null });
  });

  it("keeps the chosen libraries, even none, and drops ids that aren't text", () => {
    expect(parseSheetSettings('{"libraryIds": ["m3", 4, "f"]}').libraryIds).toEqual(["m3", "f"]);
    expect(parseSheetSettings('{"libraryIds": []}').libraryIds).toEqual([]);
  });
});

describe("withLibraryIds", () => {
  it("sets the libraries and keeps the heading overrides", () => {
    const settings = withHeadingOverride(EMPTY_SHEET_SETTINGS, "a", "GCD");
    expect(withLibraryIds(settings, ["m3"])).toEqual({
      headingOverrides: { a: "GCD" },
      libraryIds: ["m3"],
    });
  });
});

describe("withHeadingOverride", () => {
  it("sets a heading, sets 'no heading', and goes back to automatic", () => {
    let settings = withHeadingOverride(EMPTY_SHEET_SETTINGS, "a", "GCD");
    settings = withHeadingOverride(settings, "b", null);
    expect(settings.headingOverrides).toEqual({ a: "GCD", b: null });
    expect(withHeadingOverride(settings, "a", undefined).headingOverrides).toEqual({ b: null });
  });

  it("leaves the settings it was given unchanged", () => {
    withHeadingOverride(EMPTY_SHEET_SETTINGS, "a", "GCD");
    expect(EMPTY_SHEET_SETTINGS.headingOverrides).toEqual({});
  });
});

describe("loading the settings saved before sheets per exam", () => {
  it("reads them from where the one sheet was saved", () => {
    const store = fakeStore();
    const settings = { headingOverrides: { a: "Big O Notation", b: null }, libraryIds: ["m3"] };
    store.setItem("cheat-sheet-builder/sheet", JSON.stringify(settings));
    expect(loadSheetSettings(store)).toEqual(settings);
  });
});
