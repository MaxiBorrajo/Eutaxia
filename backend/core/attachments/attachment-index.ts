import { embedText } from "../memory/embeddings.ts";
import { documentText } from "../retrieval/extraction/document-text.ts";
import { type Embed, indexText, scheduleIndexing } from "../retrieval/indexing.ts";
import type { AttachmentRepository } from "../../infrastructure/db/repositories/attachment-repository.ts";

// Bounds how long one chat file can keep the indexing queue busy.
export const MAX_CHUNKS_PER_FILE = 500;

export async function indexAttachment(
  dataDir: string,
  repo: AttachmentRepository,
  id: number,
  embed: Embed,
): Promise<void> {
  const row = await repo.findById(id);
  // A file with scanned pages is indexed once OCR has read them.
  if (!row || row.indexedAt !== null || row.scan?.status === "pending") return;
  const text = await documentText(dataDir, row);
  if (text === undefined) return;

  const indexed = await indexText(text, MAX_CHUNKS_PER_FILE, {
    countChunks: () => repo.countChunks(id),
    exists: async () => (await repo.findById(id)) !== undefined,
    addChunk: (chunk) => repo.addChunk({ attachmentId: id, ...chunk }),
  }, embed);
  if (indexed) await repo.markIndexed(id, Date.now());
}

/** Indexes the file in the background, without making the caller wait for it. */
export function scheduleAttachmentIndexing(
  dataDir: string,
  repo: AttachmentRepository,
  id: number,
): void {
  scheduleIndexing(
    `attachment ${id}`,
    () => indexAttachment(dataDir, repo, id, embedText),
  );
}
