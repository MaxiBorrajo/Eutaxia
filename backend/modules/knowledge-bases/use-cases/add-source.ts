import { cleanName, cleanPriority } from "../lib/clean-input.ts";
import { toSourceDto } from "../lib/dto.ts";
import { findBaseOrThrow, touchBase } from "../lib/find-or-throw.ts";
import type { KnowledgeBaseDeps, KnowledgeSourceDto } from "../types.ts";

export async function addSource(
  deps: KnowledgeBaseDeps,
  kbId: number,
  input: { name?: unknown; priority?: unknown },
): Promise<KnowledgeSourceDto> {
  await findBaseOrThrow(deps, kbId);
  const row = await deps.repo.createSource({
    kbId,
    name: cleanName(input.name, "Source name"),
    priority: cleanPriority(input.priority),
    createdAt: Date.now(),
  });
  await touchBase(deps, kbId);
  return toSourceDto(row, []);
}
