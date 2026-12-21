import { AppError } from "../../../core/api/errors.ts";
import type { BeeContext } from "../../../core/microkernel/bee-plugin.ts";
import { searchKnowledgeBase } from "../use-cases/search-knowledge-base.ts";
import type { KnowledgeBaseDeps } from "../types.ts";

/**
 * Search as plugins call it through BeeContext: the base comes from their
 * config, so its id arrives as text.
 */
export function createPluginKnowledgeSearch(
  deps: KnowledgeBaseDeps,
): BeeContext["searchKnowledge"] {
  return (kbId, query, opts) => {
    const id = Number(kbId);
    if (!Number.isInteger(id) || id < 1) {
      return Promise.reject(new AppError("Knowledge base not found.", 404));
    }
    return searchKnowledgeBase(deps, id, { query, limit: opts?.limit });
  };
}
