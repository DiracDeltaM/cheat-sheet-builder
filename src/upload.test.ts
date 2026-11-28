import { describe, expect, it } from "vitest";
import sampleText from "../samples/math314-tagged.json?raw";
import type { Block } from "./block";
import { parseLibraries } from "./libraries";
import {
  applyUpload,
  blockFileText,
  exportFileName,
  mergeUpload,
  readBlockFile,
  uploadLibraryName,
  type BlockFile,
} from "./upload";

function block(id: string, changes: Partial<Block> = {}): Block {
  return {
    id,
    title: `Block ${id}`,
    body: "Some text",
    kind: "theorem",
    tags: [],
    trippedUp: false,
    createdAt: 0,
    updatedAt: 0,
    ...changes,
  };
}

function readOk(fileName: string, text: string): BlockFile {
  const result = readBlockFile(fileName, text);
  if (!result.ok) throw new Error(result.message);
  return result.file;
}

const fresh = () => parseLibraries(null, []);

describe("readBlockFile", () => {
  it("reads every block of the sample file in the repo", () => {
    const file = readOk("math314-tagged.json", sampleText);
    expect(file.blocks).toHaveLength(57);
    expect(file.unreadable).toBe(0);
  });

  it("refuses a file that isn't a JSON list of blocks", () => {
    for (const text of ["# CS 124 project\n\nnot JSON", '{"blocks": []}', "[]", '[{"a": 1}, 7]']) {
      expect(readBlockFile("x", text).ok).toBe(false);
    }
  });

  it("leaves out entries without a title, a body or a known kind, and counts them", () => {
    const entries = [
      block("a"),
      { ...block("b"), title: "  " },
      { ...block("c"), kind: "lemma" },
      { id: "d", title: "No body", kind: "theorem" },
      block("e"),
    ];
    const file = readOk("mixed.json", JSON.stringify(entries));
    expect(file.blocks.map((b) => b.id)).toEqual(["a", "e"]);
    expect(file.unreadable).toBe(3);
  });
});

describe("mergeUpload", () => {
  const mine = [block("a"), block("b")];

  it("skips a block with the same content, whatever its id", () => {
    const merge = mergeUpload(mine, [{ ...block("a"), id: "other-id" }]);
    expect(merge).toEqual({ newBlocks: [], libraryIds: ["a"], alreadyHere: 1, newIds: 0 });
  });

  it("adds a block whose id is taken but whose content differs, under a new id", () => {
    const edited = block("b", { body: "Rewritten since" });
    const merge = mergeUpload(mine, [edited], () => "fresh");
    expect(merge.newBlocks).toEqual([{ ...edited, id: "fresh" }]);
    expect(merge.newIds).toBe(1);
  });

  it("adds anything else as it is", () => {
    expect(mergeUpload(mine, [block("c")]).newBlocks).toEqual([block("c")]);
  });
});

describe("applyUpload", () => {
  const samples = readOk("math314-tagged.json", sampleText);

  it("puts a file into a new library named after it, and opens that library", () => {
    const result = applyUpload([], fresh(), samples, "new library");
    const opened = result.libraryState.libraries.find(
      (library) => library.id === result.libraryState.activeId,
    );
    expect(opened?.name).toBe("math314-tagged");
    expect(opened?.blockIds).toHaveLength(57);
    expect(result.blocks).toHaveLength(57);
    expect(result.message).toBe("57 blocks added to math314-tagged.");
  });

  it("adds nothing when the same file is uploaded again", () => {
    const first = applyUpload([], fresh(), samples, "new library");
    const again = applyUpload(first.blocks, first.libraryState, samples, "open library");
    expect(again.blocks).toHaveLength(57);
    expect(again.libraryState).toEqual(first.libraryState);
    expect(again.message).toBe("Nothing new added to math314-tagged. All 57 were already there.");
  });

  it("shares blocks already in another library, and says so", () => {
    const mine = [block("a"), block("b")];
    const state = parseLibraries(null, mine);
    const file = readOk("Final.json", JSON.stringify([block("a"), block("b"), block("c")]));
    const result = applyUpload(mine, state, file, "new library");
    expect(result.blocks.map((b) => b.id)).toEqual(["a", "b", "c"]);
    expect(result.libraryState.libraries[1].blockIds).toEqual(["a", "b", "c"]);
    expect(result.message).toBe(
      "3 blocks added to Final. 2 of them are also in My library: the same blocks, so an edit shows in both.",
    );
    const all = applyUpload(mine, state, readOk("Again.json", JSON.stringify(mine)), "new library");
    expect(all.message).toBe(
      "2 blocks added to Again. All 2 are also in My library: the same blocks, so an edit shows in both.",
    );
  });

  it("adds to the open library, keeping what it had", () => {
    const state = parseLibraries(null, [block("x")]);
    const file = readOk("two.json", JSON.stringify([block("x"), block("y")]));
    const result = applyUpload([block("x")], state, file, "open library");
    expect(result.libraryState.libraries[0].blockIds).toEqual(["x", "y"]);
    expect(result.message).toBe("1 block added to My library. 1 was already there.");
  });
});

describe("uploadLibraryName", () => {
  it("drops the extension and avoids names already taken", () => {
    const libraries = fresh().libraries;
    expect(uploadLibraryName("Final.json", libraries)).toBe("Final");
    expect(uploadLibraryName("my library.json", libraries)).toBe("my library (2)");
  });
});

describe("exporting a library", () => {
  const library = [
    block("a", { tags: ["groups"], trippedUp: true }),
    block("b", { kind: "problem", body: "$x^2$" }),
  ];

  it("writes a file that uploads back as the same blocks", () => {
    expect(readOk("My library.json", blockFileText(library))).toEqual({
      fileName: "My library.json",
      blocks: library,
      unreadable: 0,
    });
  });

  it("writes each block's own fields only", () => {
    const extra = { ...library[0], somethingElse: 1 } as Block;
    expect(Object.keys(JSON.parse(blockFileText([extra]))[0])).toEqual([
      "id",
      "title",
      "body",
      "kind",
      "tags",
      "trippedUp",
      "createdAt",
      "updatedAt",
    ]);
  });

  it("uploads back into its own library as nothing new", () => {
    const state = parseLibraries(null, library);
    const file = readOk("My library.json", blockFileText(library));
    expect(applyUpload(library, state, file, "open library").message).toBe(
      "Nothing new added to My library. All 2 were already there.",
    );
  });

  it("names the file after the library, without characters file names can't hold", () => {
    expect(exportFileName("My library")).toBe("My library.json");
    expect(exportFileName("Midterm 2/3: rings?")).toBe("Midterm 2-3- rings-.json");
    expect(exportFileName("  ")).toBe("library.json");
  });
});
