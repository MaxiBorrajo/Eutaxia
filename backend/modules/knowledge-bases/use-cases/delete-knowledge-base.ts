import { findBaseOrThrow } from "../lib/find-or-throw.ts";
import { deleteBaseFiles } from "../lib/storage.ts";
import type { KnowledgeBaseDeps } from "../types.ts";

/** Deletes the base with its sources, files and index. */
export async function deleteKnowledgeBase(
  deps: KnowledgeBaseDeps,
  id: number,
): Promise<void> {
  await findBaseOrThrow(deps, id);
  // Rows first: indexing still running notices the document is gone and stops.
  await deps.repo.deleteBase(id);
  await deleteBaseFiles(deps.dataDir, id);
}
