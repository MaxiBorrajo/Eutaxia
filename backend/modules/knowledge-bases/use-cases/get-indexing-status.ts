import { toDocumentDto } from "../lib/dto.ts";
import { findBaseOrThrow } from "../lib/find-or-throw.ts";
import type { KnowledgeBaseDeps, KnowledgeDocumentDto } from "../types.ts";

/** Every file of the base with how far its indexing got. Polled by the UI. */
export async function getIndexingStatus(
  deps: KnowledgeBaseDeps,
  kbId: number,
): Promise<KnowledgeDocumentDto[]> {
  await findBaseOrThrow(deps, kbId);
  const chunks = await deps.repo.countChunksByDocument(kbId);
  return (await deps.repo.listDocuments(kbId)).map((row) =>
    toDocumentDto(row, chunks.get(row.id) ?? 0)
  );
}
