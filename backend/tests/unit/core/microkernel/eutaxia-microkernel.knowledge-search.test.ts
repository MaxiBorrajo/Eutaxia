import { assertEquals } from "@std/assert";
import { EutaxiaMicrokernel } from "../../../../core/microkernel/eutaxia-microkernel.ts";
import type { BeeContext } from "../../../../core/microkernel/bee-plugin.ts";
import CounterPlugin from "../../../../plugins/counter/index.ts";

let capturedContext: BeeContext | undefined;

class ContextCapturingPlugin extends CounterPlugin {
  override initialize(context: BeeContext): void {
    capturedContext = context;
  }
}

Deno.test("BeeContext.searchKnowledge() reaches the search the app handed the kernel", async () => {
  const kernel = EutaxiaMicrokernel.getInstance();
  const tempDir = await Deno.makeTempDir();
  kernel.configure({ dataDir: tempDir, configDir: tempDir });
  const calls: unknown[][] = [];
  kernel.setKnowledgeSearch((...args) => {
    calls.push(args);
    return Promise.resolve({ hits: [], pendingDocuments: ["a.pdf"] });
  });

  const plugin = new ContextCapturingPlugin();
  plugin.name = "ctx-knowledge-plugin";
  await kernel.register(plugin);
  try {
    const result = await capturedContext!.searchKnowledge("3", "semáforo", { limit: 2 });
    assertEquals(result, { hits: [], pendingDocuments: ["a.pdf"] });
    assertEquals(calls, [["3", "semáforo", { limit: 2 }]]);
  } finally {
    await kernel.unregister(plugin.name);
    capturedContext = undefined;
  }
});
