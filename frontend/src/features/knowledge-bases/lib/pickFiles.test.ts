import { describe, expect, it } from "vitest";
import { pickFromEntries, pickFromInput, uploadBatches } from "./pickFiles";

function fileEntry(name: string, size = 1): FileSystemEntry {
  const file = new File(["x".repeat(size)], name);
  return {
    isFile: true,
    isDirectory: false,
    name,
    file: (resolve: (f: File) => void) => resolve(file),
  } as unknown as FileSystemEntry;
}

/** Hands its entries out two at a time, as a real reader does in batches. */
function folderEntry(name: string, children: FileSystemEntry[]): FileSystemEntry {
  return {
    isFile: false,
    isDirectory: true,
    name,
    createReader: () => {
      let next = 0;
      return {
        readEntries: (resolve: (entries: FileSystemEntry[]) => void) => {
          resolve(children.slice(next, next + 2));
          next += 2;
        },
      };
    },
  } as unknown as FileSystemEntry;
}

describe("pickFromEntries", () => {
  it("walks a dropped folder into its subfolders, naming files by their path inside it", async () => {
    const picked = await pickFromEntries([
      folderEntry("Concurrente", [
        fileEntry("Clase 10.pdf"),
        fileEntry("Clase 2.pdf"),
        folderEntry("Unidad 1", [fileEntry("Semaforos.pdf"), fileEntry(".DS_Store")]),
        fileEntry("video.mp4"),
        fileEntry("desktop.ini"),
      ]),
      fileEntry("Programa.docx"),
    ]);

    expect(picked.files.map((f) => f.path)).toEqual([
      "Clase 2.pdf",
      "Clase 10.pdf",
      "Programa.docx",
      "Unidad 1/Semaforos.pdf",
    ]);
    expect(picked.leftOut).toEqual(["video.mp4"]);
  });
});

describe("pickFromInput", () => {
  it("drops the chosen folder's own name from each path", () => {
    const file = new File(["x"], "Clase 04.pdf");
    Object.defineProperty(file, "webkitRelativePath", { value: "Concurrente/Unidad 1/Clase 04.pdf" });

    expect(pickFromInput([file, new File(["x"], "Notas.md")]).files.map((f) => f.path)).toEqual([
      "Notas.md",
      "Unidad 1/Clase 04.pdf",
    ]);
  });
});

describe("uploadBatches", () => {
  const sized = (bytes: number) => ({ size: bytes }) as File;

  it("sends at most 10 files per request", () => {
    const batches = uploadBatches(Array.from({ length: 23 }, () => sized(1)));
    expect(batches.map((b) => b.length)).toEqual([10, 10, 3]);
  });

  it("starts a new request before going over 100MB, and sends a bigger file alone", () => {
    const mb = 1024 * 1024;
    const batches = uploadBatches([sized(60 * mb), sized(60 * mb), sized(150 * mb), sized(1)]);
    expect(batches.map((b) => b.map((f) => f.size / mb))).toEqual([[60], [60], [150], [1 / mb]]);
  });
});
