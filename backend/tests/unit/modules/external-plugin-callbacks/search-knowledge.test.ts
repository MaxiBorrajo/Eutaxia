import { assertEquals } from "@std/assert";
import { AppError } from "../../../../core/api/errors.ts";
import type { BeeContext } from "../../../../core/microkernel/bee-plugin.ts";
import type { EutaxiaMicrokernel } from "../../../../core/microkernel/eutaxia-microkernel.ts";
import { handleExternalPluginSearchKnowledge } from "../../../../modules/external-plugin-callbacks/use-cases/search-knowledge.ts";

const headers = { "content-type": "application/json" };

function kernelWith(search: BeeContext["searchKnowledge"]) {
  return { searchKnowledge: search } as unknown as EutaxiaMicrokernel;
}

function post(body: unknown): Request {
  return new Request("http://localhost/search-knowledge", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

Deno.test("search-knowledge callback - answers with the search result", async () => {
  const calls: unknown[][] = [];
  const kernel = kernelWith((...args) => {
    calls.push(args);
    return Promise.resolve({ hits: [], pendingDocuments: [] });
  });

  const res = await handleExternalPluginSearchKnowledge(
    kernel,
    post({ kbId: "1", query: "semáforo", limit: 3 }),
    headers,
  );

  assertEquals(res.status, 200);
  assertEquals((await res.json()).data, { hits: [], pendingDocuments: [] });
  assertEquals(calls, [["1", "semáforo", { limit: 3 }]]);
});

Deno.test("search-knowledge callback - passes on why the search failed, with its status", async () => {
  const kernel = kernelWith(() =>
    Promise.reject(new AppError("Knowledge base not found.", 404))
  );

  const res = await handleExternalPluginSearchKnowledge(
    kernel,
    post({ kbId: "9", query: "semáforo" }),
    headers,
  );

  assertEquals(res.status, 404);
  assertEquals((await res.json()).errors, ["Knowledge base not found."]);
});

Deno.test("search-knowledge callback - a request without a base or query is refused", async () => {
  const kernel = kernelWith(() => Promise.reject(new Error("should not search")));

  for (const body of [{ query: "x" }, { kbId: "1" }, { kbId: 1, query: "x" }]) {
    const res = await handleExternalPluginSearchKnowledge(kernel, post(body), headers);
    assertEquals(res.status, 400);
  }
});
