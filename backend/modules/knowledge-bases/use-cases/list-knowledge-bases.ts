import type { KnowledgeBaseDeps, KnowledgeBaseSummaryDto } from "../types.ts";

export async function listKnowledgeBases(
  deps: KnowledgeBaseDeps,
): Promise<KnowledgeBaseSummaryDto[]> {
  return (await deps.repo.listBases()).map((base) => ({
    id: base.id,
    name: base.name,
    description: base.description,
    embeddingModel: base.embeddingModel,
    sourceCount: base.sourceCount,
    documentCount: base.documentCount,
    createdAt: base.createdAt,
    updatedAt: base.updatedAt,
  }));
}
