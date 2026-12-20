import { join } from "node:path";
import { mkdir } from "node:fs/promises";
import { loadScanImage, type ScanState, type StoredFile } from "./scanned-content.ts";
import { createSerialQueue } from "../serial-queue.ts";

export type Recognize = (image: Uint8Array) => Promise<string>;
export type WithOcrEngine = <T>(
  dataDir: string,
  use: (recognize: Recognize) => Promise<T>,
) => Promise<T>;

const OCR_LANGUAGES = ["spa", "eng"];
// Small print needs more pixels than a screen does.
const OCR_RENDER_SCALE = 2;
// Long enough to download the language data (about 9MB) the first time.
const ENGINE_START_TIMEOUT_MS = 120_000;

/**
 * Tesseract runs locally. Its language data is downloaded once into the data
 * folder and read from there afterwards, so OCR then works offline.
 */
export const withTesseract: WithOcrEngine = async (dataDir, use) => {
  const cachePath = join(dataDir, "ocr");
  await mkdir(cachePath, { recursive: true });
  const { createWorker } = await import("tesseract.js");
  let worker: Awaited<ReturnType<typeof createWorker>>;
  // Tesseract reports a failed language download here and keeps waiting
  // instead of rejecting, which would leave the file and the queue stuck.
  let reportError: (error: unknown) => void = () => {};
  const failed = new Promise<never>((_, reject) => (reportError = reject));
  failed.catch(() => {});
  const starting = createWorker(OCR_LANGUAGES, 1, {
    cachePath,
    errorHandler: (error: unknown) => reportError(error),
  });
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    worker = await Promise.race([
      starting,
      failed,
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error(`it did not start within ${ENGINE_START_TIMEOUT_MS / 1000}s`)),
          ENGINE_START_TIMEOUT_MS,
        );
      }),
    ]);
  } catch (error) {
    starting.then((late) => late.terminate()).catch(() => {});
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(
      `the text recognition engine could not start; the first time it needs internet to download its language data (${detail})`,
    );
  } finally {
    clearTimeout(timer);
  }
  try {
    return await use(async (image) => (await worker.recognize(image)).data.text);
  } finally {
    await worker.terminate();
  }
};

export interface ScannedFile extends StoredFile {
  originalName: string;
  scan: ScanState | null;
}

/** Where a file's OCR progress is kept. */
export interface ScanStore {
  /** Undefined once the file is deleted, which stops the read. */
  find(): Promise<ScannedFile | undefined>;
  updateScan(scan: ScanState): Promise<void>;
}

/** Reads every source not read yet, saving progress after each one. */
export async function recognizeScans(
  dataDir: string,
  store: ScanStore,
  withEngine: WithOcrEngine,
): Promise<void> {
  const file = await store.find();
  if (!file?.scan || file.scan.status === "done") return;
  const scan: ScanState = {
    ...file.scan,
    texts: { ...file.scan.texts },
    status: "pending",
    error: undefined,
  };
  await store.updateScan(scan);

  try {
    await withEngine(dataDir, async (recognize) => {
      for (const source of scan.sources) {
        if (scan.texts[source.key] !== undefined) continue;
        // The user can delete the file while it is being read.
        if (!(await store.find())) return;
        try {
          const image = await loadScanImage(dataDir, file, source, OCR_RENDER_SCALE);
          scan.texts[source.key] = (await recognize(image.bytes)).trim();
        } catch (error) {
          console.error(`[OCR] Could not read ${source.label} of '${file.originalName}':`, error);
          scan.texts[source.key] = "";
        }
        await store.updateScan(scan);
      }
    });
    scan.status = "done";
  } catch (error) {
    scan.status = "failed";
    scan.error = error instanceof Error ? error.message : String(error);
  }
  await store.updateScan(scan);
}

// One engine at a time: each one loads its own language data and saturates the CPU.
const recognitionQueue = createSerialQueue((key, error) =>
  console.error(`[OCR] Could not read the images of ${key}:`, error)
);

/** Every module reads its scanned files through this one queue. */
export function scheduleRecognition(key: string, job: () => Promise<void>): void {
  recognitionQueue.schedule(key, job);
}
