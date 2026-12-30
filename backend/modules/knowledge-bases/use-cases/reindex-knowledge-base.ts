import { AppError } from "../../../core/api/errors.ts";
import { findBaseOrThrow } from "../lib/find-or-throw.ts";
import { deleteExtractedText } from "../lib/storage.ts";
import type { KnowledgeBaseDeps, KnowledgeDocumentDto } from "../types.ts";
import { getIndexingStatus } from "./get-indexing-status.ts";

/**
 * Reads and embeds every file of the base again from its original, so files
 * indexed before an improvement to text extraction get it too. Scanned pages
 * go through OCR again.
 */
export async function reindexKnowledgeBase(
  deps: KnowledgeBaseDeps,
  kbId: number,
): Promise<KnowledgeDocumentDto[]> {
  await findBaseOrThrow(deps, kbId);
  const documents = await deps.repo.listDocuments(kbId);
  // A job still running would keep adding the chunks of the old text.
  if (documents.some((d) => d.indexedAt === null && d.error === null)) {
    throw new AppError(
      "Some files are still being indexed. Index the base again once they are ready.",
      409,
    );
  }
  for (const document of documents) {
    if (document.extractedTextPath) {
      await deleteExtractedText(deps.dataDir, document.extractedTextPath);
    }
    await deps.repo.resetIndexing(document.id);
    deps.scheduleIndexing?.(document.id);
  }
  return await getIndexingStatus(deps, kbId);
}
