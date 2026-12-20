import {
  recognizeScans,
  scheduleRecognition,
  withTesseract,
  type WithOcrEngine,
} from "../retrieval/extraction/ocr.ts";
import { scheduleAttachmentIndexing } from "./attachment-index.ts";
import { isImageMimeType } from "../retrieval/extraction/mime-types.ts";
import type { AttachmentRepository } from "../../infrastructure/db/repositories/attachment-repository.ts";

/** Reads every source not read yet, saving progress after each one. */
export async function recognizeAttachment(
  dataDir: string,
  repo: AttachmentRepository,
  id: number,
  withEngine: WithOcrEngine,
): Promise<void> {
  await recognizeScans(dataDir, {
    find: () => repo.findById(id),
    updateScan: (scan) => repo.updateScan(id, scan),
  }, withEngine);
}

/**
 * Reads one file at a time in the background. A chat file is then indexed
 * again, so search finds the recognized text.
 */
export function scheduleAttachmentRecognition(
  dataDir: string,
  repo: AttachmentRepository,
  id: number,
): void {
  scheduleRecognition(`attachment ${id}`, async () => {
    await recognizeAttachment(dataDir, repo, id, withTesseract);
    const row = await repo.findById(id);
    // Images are sent whole, never searched.
    if (row?.scan?.status === "done" && row.executionId === null && !isImageMimeType(row.mimeType)) {
      await repo.resetIndex(id);
      scheduleAttachmentIndexing(dataDir, repo, id);
    }
  });
}

/** Resumes reads cut short by a restart, and retries the failed ones. */
export async function ensureScansRead(
  dataDir: string,
  repo: AttachmentRepository,
  ids: number[],
): Promise<void> {
  for (const id of ids) {
    const row = await repo.findById(id);
    if (row?.scan && row.scan.status !== "done") {
      scheduleAttachmentRecognition(dataDir, repo, id);
    }
  }
}
