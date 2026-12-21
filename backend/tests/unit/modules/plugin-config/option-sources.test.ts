import { assertEquals } from "@std/assert";
import type { PluginConfigOptionsSource } from "../../../../core/microkernel/bee-plugin.ts";
import { initORM } from "../../../../infrastructure/db/orm.ts";
import { KnowledgeBaseRepository } from "../../../../infrastructure/db/repositories/knowledge-base-repository.ts";
import { createOptionLister } from "../../../../modules/plugin-config/option-sources.ts";

Deno.test("option sources - the knowledge bases list offers each base by id, named", async () => {
  const db = await initORM(await Deno.makeTempDir());
  const listOptions = createOptionLister(db);
  const now = Date.now();
  const base = await new KnowledgeBaseRepository(db).createBase({
    name: "Sistemas Operativos",
    embeddingModel: "nomic-embed-text",
    createdAt: now,
    updatedAt: now,
  });

  // The DB is shared between tests, so other bases may be listed too.
  const options = await listOptions("knowledge-bases");
  assertEquals(
    options.filter((o) => o.value === String(base.id)),
    [{ value: String(base.id), label: "Sistemas Operativos" }],
  );
});

Deno.test("option sources - a list this version does not have offers nothing", async () => {
  const listOptions = createOptionLister(await initORM(await Deno.makeTempDir()));
  assertEquals(await listOptions("calendars" as PluginConfigOptionsSource), []);
});
