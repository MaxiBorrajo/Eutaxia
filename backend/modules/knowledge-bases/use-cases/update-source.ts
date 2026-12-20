import { cleanName, cleanPriority } from "../lib/clean-input.ts";
import { toSourceDto } from "../lib/dto.ts";
import { findSourceOrThrow, touchBase } from "../lib/find-or-throw.ts";
import type { KnowledgeBaseDeps, KnowledgeSourceDto } from "../types.ts";
import { getIndexingStatus } from "./get-indexing-status.ts";

/** Chunks keep no priority of their own, so a new one applies to the next search. */
export async function updateSource(
  deps: KnowledgeBaseDeps,
  id: number,
  input: { name?: unknown; priority?: unknown },
): Promise<KnowledgeSourceDto> {
  const source = await findSourceOrThrow(deps, id);
  await deps.repo.updateSource(id, {
    ...(input.name !== undefined && { name: cleanName(input.name, "Source name") }),
    ...(input.priority !== undefined && { priority: cleanPriority(input.priority) }),
  });
  await touchBase(deps, source.kbId);
  const documents = await getIndexingStatus(deps, source.kbId);
  return toSourceDto(
    (await deps.repo.findSource(id))!,
    documents.filter((d) => d.sourceId === id),
  );
}
