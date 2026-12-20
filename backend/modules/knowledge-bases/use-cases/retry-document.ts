import { AppError } from "../../../core/api/errors.ts";
import { toDocumentDto } from "../lib/dto.ts";
import { findDocumentOrThrow } from "../lib/find-or-throw.ts";
import type { KnowledgeBaseDeps, KnowledgeDocumentDto } from "../types.ts";

/** Queues a failed file again, for example once Ollama is running. */
export async function retryDocument(
  deps: KnowledgeBaseDeps,
  id: number,
): Promise<KnowledgeDocumentDto> {
  const document = await findDocumentOrThrow(deps, id);
  if (document.error === null) {
    throw new AppError("This file has not failed: there is nothing to retry.", 409);
  }
  await deps.repo.setError(id, null);
  deps.scheduleIndexing?.(id);
  return toDocumentDto({ ...document, error: null }, await deps.repo.countChunks(id));
}
