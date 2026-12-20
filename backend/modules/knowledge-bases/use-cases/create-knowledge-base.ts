import { EMBEDDING_MODEL } from "../../../core/memory/embeddings.ts";
import { cleanDescription, cleanName } from "../lib/clean-input.ts";
import { toBaseDto } from "../lib/dto.ts";
import type { KnowledgeBaseDeps, KnowledgeBaseDto } from "../types.ts";

export async function createKnowledgeBase(
  deps: KnowledgeBaseDeps,
  input: { name?: unknown; description?: unknown },
): Promise<KnowledgeBaseDto> {
  const now = Date.now();
  const row = await deps.repo.createBase({
    name: cleanName(input.name, "Name"),
    description: cleanDescription(input.description),
    embeddingModel: EMBEDDING_MODEL,
    createdAt: now,
    updatedAt: now,
  });
  return toBaseDto(row, []);
}
