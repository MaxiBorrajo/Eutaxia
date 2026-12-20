import {
  findDocumentOrThrow,
  findSourceOrThrow,
  touchBase,
} from "../lib/find-or-throw.ts";
import { deleteDocumentFiles } from "../lib/storage.ts";
import type { KnowledgeBaseDeps } from "../types.ts";

/** Removes the file and its chunks. */
export async function deleteDocument(
  deps: KnowledgeBaseDeps,
  id: number,
): Promise<void> {
  const document = await findDocumentOrThrow(deps, id);
  const source = await findSourceOrThrow(deps, document.sourceId);
  await deps.repo.deleteDocument(id);
  await deleteDocumentFiles(deps.dataDir, document);
  await touchBase(deps, source.kbId);
}
