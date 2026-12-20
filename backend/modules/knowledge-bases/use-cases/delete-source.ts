import { findSourceOrThrow, touchBase } from "../lib/find-or-throw.ts";
import { deleteDocumentFiles } from "../lib/storage.ts";
import type { KnowledgeBaseDeps } from "../types.ts";

/** Deletes the source with its files and their index. */
export async function deleteSource(
  deps: KnowledgeBaseDeps,
  id: number,
): Promise<void> {
  const source = await findSourceOrThrow(deps, id);
  const documents = await deps.repo.listSourceDocuments(id);
  await deps.repo.deleteSource(id);
  for (const document of documents) {
    await deleteDocumentFiles(deps.dataDir, document);
  }
  await touchBase(deps, source.kbId);
}
