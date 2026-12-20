import { AppError } from "../../../core/api/errors.ts";
import type {
  KnowledgeBase,
  KnowledgeDocument,
  KnowledgeSource,
} from "../../../infrastructure/db/repositories/knowledge-base-repository.ts";
import type { KnowledgeBaseDeps } from "../types.ts";

export async function findBaseOrThrow(
  deps: KnowledgeBaseDeps,
  id: number,
): Promise<KnowledgeBase> {
  const base = await deps.repo.findBase(id);
  if (!base) throw new AppError("Knowledge base not found.", 404);
  return base;
}

export async function findSourceOrThrow(
  deps: KnowledgeBaseDeps,
  id: number,
): Promise<KnowledgeSource> {
  const source = await deps.repo.findSource(id);
  if (!source) throw new AppError("Source not found.", 404);
  return source;
}

export async function findDocumentOrThrow(
  deps: KnowledgeBaseDeps,
  id: number,
): Promise<KnowledgeDocument> {
  const document = await deps.repo.findDocument(id);
  if (!document) throw new AppError("File not found.", 404);
  return document;
}

/** Content changed: the base shows when it was last updated. */
export async function touchBase(deps: KnowledgeBaseDeps, kbId: number): Promise<void> {
  await deps.repo.updateBase(kbId, { updatedAt: Date.now() });
}
