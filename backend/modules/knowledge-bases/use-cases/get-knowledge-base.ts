import { toBaseDto, toSourceDto } from "../lib/dto.ts";
import { findBaseOrThrow } from "../lib/find-or-throw.ts";
import type { KnowledgeBaseDeps, KnowledgeBaseDto } from "../types.ts";
import { getIndexingStatus } from "./get-indexing-status.ts";

export async function getKnowledgeBase(
  deps: KnowledgeBaseDeps,
  id: number,
): Promise<KnowledgeBaseDto> {
  const base = await findBaseOrThrow(deps, id);
  const documents = await getIndexingStatus(deps, id);
  const sources = (await deps.repo.listSources(id)).map((source) =>
    toSourceDto(source, documents.filter((d) => d.sourceId === source.id))
  );
  return toBaseDto(base, sources);
}
