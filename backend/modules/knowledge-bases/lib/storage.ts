import { extname, join } from "node:path";
import { mkdir } from "node:fs/promises";

// Originals are kept for good: they can be opened and go into every export.
function baseDir(kbId: number): string {
  return join("knowledge", String(kbId));
}

/** Returns the path under the data folder. */
export async function saveDocumentFile(
  dataDir: string,
  kbId: number,
  bytes: Uint8Array,
  originalName: string,
): Promise<string> {
  const storagePath = join(baseDir(kbId), `${crypto.randomUUID()}${extname(originalName)}`);
  await mkdir(join(dataDir, baseDir(kbId)), { recursive: true });
  await Deno.writeFile(join(dataDir, storagePath), bytes);
  return storagePath;
}

export async function saveExtractedText(
  dataDir: string,
  kbId: number,
  text: string,
): Promise<string> {
  const dir = join(baseDir(kbId), "extracted");
  const storagePath = join(dir, `${crypto.randomUUID()}.txt`);
  await mkdir(join(dataDir, dir), { recursive: true });
  await Deno.writeTextFile(join(dataDir, storagePath), text);
  return storagePath;
}

export async function readDocumentFile(
  dataDir: string,
  storagePath: string,
): Promise<Uint8Array> {
  return await Deno.readFile(join(dataDir, storagePath));
}

async function removeIfPresent(path: string, recursive = false): Promise<void> {
  try {
    await Deno.remove(path, { recursive });
  } catch (error) {
    if (!(error instanceof Deno.errors.NotFound)) throw error;
  }
}

export async function deleteDocumentFiles(
  dataDir: string,
  document: { storagePath: string; extractedTextPath: string | null },
): Promise<void> {
  await removeIfPresent(join(dataDir, document.storagePath));
  if (document.extractedTextPath) {
    await removeIfPresent(join(dataDir, document.extractedTextPath));
  }
}

export async function deleteExtractedText(dataDir: string, extractedTextPath: string): Promise<void> {
  await removeIfPresent(join(dataDir, extractedTextPath));
}

export async function deleteBaseFiles(dataDir: string, kbId: number): Promise<void> {
  await removeIfPresent(join(dataDir, baseDir(kbId)), true);
}

export async function sha256Hex(bytes: Uint8Array<ArrayBuffer>): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}
