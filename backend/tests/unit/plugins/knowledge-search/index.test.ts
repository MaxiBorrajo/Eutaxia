import { assert, assertEquals, assertStringIncludes } from "@std/assert";
import type {
  BeeContext,
  KnowledgeHit,
  KnowledgeSearchResult,
} from "../../../../core/microkernel/bee-plugin.ts";
import KnowledgeSearchPlugin from "../../../../plugins/knowledge-search/index.ts";

function hit(overrides: Partial<KnowledgeHit> = {}): KnowledgeHit {
  return {
    text: "Un semáforo es un contador entero con dos operaciones atómicas.",
    priority: 1,
    sourceName: "Lecture slides",
    documentId: 1,
    documentName: "Class 04 - Semaphores.pdf",
    startChar: 0,
    score: 0.2,
    ...overrides,
  };
}

function setup(options: {
  kbId?: string;
  search?: BeeContext["searchKnowledge"];
} = {}) {
  const calls: { kbId: string; query: string }[] = [];
  const context: BeeContext = {
    getDataDir: () => "",
    getModel: () => "test-model",
    requestApproval: () => Promise.resolve(true),
    reportStep: () => {},
    getConfig: (key) =>
      Promise.resolve(key === "KNOWLEDGE_BASE" ? options.kbId : undefined),
    searchKnowledge: (kbId, query, opts) => {
      calls.push({ kbId, query });
      return options.search?.(kbId, query, opts) ??
        Promise.resolve({ hits: [hit()], pendingDocuments: [] });
    },
  };
  const plugin = new KnowledgeSearchPlugin();
  plugin.initialize(context);
  return { plugin, calls };
}

const found = (result: KnowledgeSearchResult) => () => Promise.resolve(result);

Deno.test("knowledge_search satisfies its own execution tests once a base is chosen", async () => {
  const { plugin } = setup({ kbId: "1" });
  for (const testCase of plugin.executionTests) {
    const output = await plugin.process(testCase.params);
    assert(
      testCase.expect(output),
      `Execution test "${testCase.description}" failed. Got: ${output}`,
    );
  }
});

Deno.test("knowledge_search searches the chosen base with the trimmed query", async () => {
  const { plugin, calls } = setup({ kbId: "7" });
  await plugin.process({ query: "  ¿qué es un semáforo?  " });
  assertEquals(calls, [{ kbId: "7", query: "¿qué es un semáforo?" }]);
});

Deno.test("knowledge_search tags each excerpt with priority, source and file, and asks to cite", async () => {
  const { plugin } = setup({
    kbId: "1",
    search: found({
      hits: [
        hit(),
        hit({ text: "  wait decrementa el valor.  ", documentName: "Class 05.pdf" }),
      ],
      pendingDocuments: [],
    }),
  });
  const output = await plugin.process({ query: "semáforo" });

  assert(output.startsWith("Excerpts from the knowledge base for 'semáforo':"));
  assertStringIncludes(
    output,
    "[High priority · Lecture slides · Class 04 - Semaphores.pdf]\nUn semáforo es un contador",
  );
  assertStringIncludes(output, "[High priority · Lecture slides · Class 05.pdf]\nwait decrementa el valor.");
  assertStringIncludes(output, "cite the file each fact comes from");
  assert(!output.includes("No higher-priority source"));
  assert(!output.includes("still being indexed"));
});

Deno.test("knowledge_search says so when the answer comes from a lower priority", async () => {
  const { plugin } = setup({
    kbId: "1",
    search: found({
      hits: [hit({ priority: 2, sourceName: "Textbook", documentName: "Ben-Ari.pdf" })],
      pendingDocuments: [],
    }),
  });
  const output = await plugin.process({ query: "semáforo" });

  assertStringIncludes(output, "[Medium priority · Textbook · Ben-Ari.pdf]");
  assertStringIncludes(
    output,
    "No higher-priority source covers this: these excerpts come from a medium-priority source.",
  );
});

Deno.test("knowledge_search tells the model when the material does not cover the question", async () => {
  const { plugin } = setup({
    kbId: "1",
    search: found({ hits: [], pendingDocuments: [] }),
  });
  const output = await plugin.process({ query: "receta de empanadas" });

  assert(output.startsWith("The knowledge base has nothing about 'receta de empanadas'."));
  assertStringIncludes(output, "their material does not cover this");
  assert(!output.includes("still being indexed"));
});

Deno.test("knowledge_search warns that results may be incomplete while files are being indexed", async () => {
  const pending = ["a.pdf", "b.pdf", "c.pdf", "d.pdf", "e.pdf", "f.pdf", "g.pdf"];
  const { plugin } = setup({
    kbId: "1",
    search: found({ hits: [hit()], pendingDocuments: pending }),
  });
  const output = await plugin.process({ query: "semáforo" });
  assertStringIncludes(
    output,
    "Note: 7 files are still being indexed (a.pdf, b.pdf, c.pdf, d.pdf, e.pdf and 2 more), so the results may be incomplete.",
  );

  const empty = setup({
    kbId: "1",
    search: found({ hits: [], pendingDocuments: ["a.pdf"] }),
  });
  const nothingYet = await empty.plugin.process({ query: "semáforo" });
  assertStringIncludes(
    nothingYet,
    "Note: 1 file is still being indexed (a.pdf), so the results may be incomplete. Try again when indexing finishes.",
  );
});

Deno.test("knowledge_search asks for a base when none is chosen, without searching", async () => {
  const { plugin, calls } = setup();
  const output = await plugin.process({ query: "semáforo" });
  assertStringIncludes(output, "No knowledge base is selected for this tool.");
  assertEquals(calls, []);
});

Deno.test("knowledge_search passes on why a search failed", async () => {
  const { plugin } = setup({
    kbId: "99",
    search: () => Promise.reject(new Error("Knowledge base not found.")),
  });
  const output = await plugin.process({ query: "semáforo" });
  assert(output.startsWith("Could not search the knowledge base: Knowledge base not found."));
  assertStringIncludes(output, "choose another one in the settings");
});
