import { chunkText } from "../../../core/retrieval/chunking.ts";
import { indexText } from "../../../core/retrieval/indexing.ts";
import {
  documentText,
  extractDocument,
} from "../../../core/retrieval/extraction/document-text.ts";
import {
  recognizeScans,
  type WithOcrEngine,
} from "../../../core/retrieval/extraction/ocr.ts";
import { isTextMimeType } from "../../../core/retrieval/extraction/mime-types.ts";
import type { KnowledgeDocument } from "../../../infrastructure/db/repositories/knowledge-base-repository.ts";
import type { KnowledgeBaseDeps } from "../types.ts";
import { readDocumentFile, saveExtractedText } from "./storage.ts";

// A whole textbook: about 9 million characters.
export const MAX_CHUNKS_PER_DOCUMENT = 5000;

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Extracts the text on the first run, so uploading never waits for it. */
async function withExtractedText(
  deps: KnowledgeBaseDeps,
  row: KnowledgeDocument,
  kbId: number,
): Promise<KnowledgeDocument> {
  if (row.extractedTextPath !== null || isTextMimeType(row.mimeType)) return row;
  let extracted;
  try {
    extracted = await extractDocument(
      await readDocumentFile(deps.dataDir, row.storagePath),
      row.mimeType,
    );
  } catch (error) {
    throw new Error(`Could not read '${row.originalName}': ${errorMessage(error)}`);
  }
  if (!extracted) return row;
  const extractedTextPath = await saveExtractedText(deps.dataDir, kbId, extracted.text);
  const scan = extracted.sources.length > 0
    ? { sources: extracted.sources, texts: {}, status: "pending" as const }
    : null;
  await deps.repo.setExtractedText(row.id, extractedTextPath, scan);
  return { ...row, extractedTextPath, scan };
}

/**
 * Takes a document as far as it can go: extracts its text, hands it to OCR
 * when it has scanned pages not read yet, and stores the chunks not stored
 * yet. Run again, it resumes where it stopped. A failure is kept in the
 * document's `error` and rethrown.
 */
export async function indexDocument(
  deps: KnowledgeBaseDeps,
  id: number,
): Promise<void> {
  let row = await deps.repo.findDocument(id);
  if (!row || row.indexedAt !== null) return;
  const source = await deps.repo.findSource(row.sourceId);
  const base = source && await deps.repo.findBase(source.kbId);
  if (!base) return;
  if (row.error !== null) await deps.repo.setError(id, null);

  try {
    row = await withExtractedText(deps, row, base.id);
    // OCR indexes the file once its scanned pages are read.
    if (row.scan && row.scan.status !== "done") {
      deps.scheduleRecognition?.(id);
      return;
    }
    const text = (await documentText(deps.dataDir, row)) ?? "";
    const total = Math.min(chunkText(text).length, MAX_CHUNKS_PER_DOCUMENT);
    if (row.totalChunks !== total) await deps.repo.setTotalChunks(id, total);

    const indexed = await indexText(text, MAX_CHUNKS_PER_DOCUMENT, {
      countChunks: () => deps.repo.countChunks(id),
      exists: async () => (await deps.repo.findDocument(id)) !== undefined,
      addChunk: (chunk) => deps.repo.addChunk(id, chunk),
    }, deps.embedWith(base.embeddingModel));
    if (indexed) await deps.repo.markIndexed(id, Date.now());
  } catch (error) {
    // The user can delete the file while it is being indexed.
    if (await deps.repo.findDocument(id)) await deps.repo.setError(id, errorMessage(error));
    throw error;
  }
}

/** Reads the scanned pages, then queues the document for indexing again. */
export async function recognizeDocument(
  deps: KnowledgeBaseDeps,
  id: number,
  withEngine: WithOcrEngine,
): Promise<void> {
  await recognizeScans(deps.dataDir, {
    find: () => deps.repo.findDocument(id),
    updateScan: (scan) => deps.repo.updateScan(id, scan),
  }, withEngine);
  const scan = (await deps.repo.findDocument(id))?.scan;
  if (scan?.status === "done") {
    deps.scheduleIndexing?.(id);
  } else if (scan?.status === "failed") {
    await deps.repo.setError(id, `Its scanned pages could not be read: ${scan.error}`);
  }
}

/** Indexing cut short by a restart resumes; failed files are tried again. */
export async function resumeIndexing(deps: KnowledgeBaseDeps): Promise<void> {
  for (const id of await deps.repo.findUnindexedDocumentIds()) {
    deps.scheduleIndexing?.(id);
  }
}
