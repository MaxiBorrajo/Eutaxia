import type {
  PluginConfigOption,
  PluginConfigOptionsSource,
} from "../../core/microkernel/bee-plugin.ts";
import type { AppDatabase } from "../../infrastructure/db/orm.ts";
import { KnowledgeBaseRepository } from "../../infrastructure/db/repositories/knowledge-base-repository.ts";

/** The lists a config field can be picked from, read fresh each time. */
export function createOptionLister(
  db: AppDatabase,
): (source: PluginConfigOptionsSource) => Promise<PluginConfigOption[]> {
  const sources: Record<
    PluginConfigOptionsSource,
    () => Promise<PluginConfigOption[]>
  > = {
    "knowledge-bases": async () =>
      (await new KnowledgeBaseRepository(db).listBases()).map((base) => ({
        value: String(base.id),
        label: base.name,
      })),
  };
  // An external plugin's fields arrive as JSON and may name a list this
  // version does not have: nothing to pick from then.
  return (source) => sources[source]?.() ?? Promise.resolve([]);
}
