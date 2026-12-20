import { cleanDescription, cleanName } from "../lib/clean-input.ts";
import { findBaseOrThrow } from "../lib/find-or-throw.ts";
import type { KnowledgeBaseDeps, KnowledgeBaseDto } from "../types.ts";
import { getKnowledgeBase } from "./get-knowledge-base.ts";

export async function updateKnowledgeBase(
  deps: KnowledgeBaseDeps,
  id: number,
  input: { name?: unknown; description?: unknown },
): Promise<KnowledgeBaseDto> {
  await findBaseOrThrow(deps, id);
  await deps.repo.updateBase(id, {
    ...(input.name !== undefined && { name: cleanName(input.name, "Name") }),
    ...(input.description !== undefined && {
      description: cleanDescription(input.description),
    }),
    updatedAt: Date.now(),
  });
  return await getKnowledgeBase(deps, id);
}
