import { assertEquals, assertRejects } from "@std/assert";
import { chunkText } from "../../../../core/retrieval/chunking.ts";
import {
  type ChunkStore,
  type IndexedChunk,
  indexText,
} from "../../../../core/retrieval/indexing.ts";

const embed = (text: string) => Promise.resolve([text.length]);

function memoryStore() {
  const chunks: IndexedChunk[] = [];
  let deleted = false;
  const store: ChunkStore = {
    countChunks: () => Promise.resolve(chunks.length),
    exists: () => Promise.resolve(!deleted),
    addChunk: (chunk) => {
      chunks.push(chunk);
      return Promise.resolve();
    },
  };
  return { store, chunks, delete: () => (deleted = true) };
}

const text = "palabra ".repeat(1000);

Deno.test("indexText - stores every chunk in order, with its embedding", async () => {
  const { store, chunks } = memoryStore();

  assertEquals(await indexText(text, 100, store, embed), true);

  const expected = chunkText(text);
  assertEquals(chunks.map((c) => c.chunkIndex), expected.map((_, i) => i));
  assertEquals(chunks[1].startChar, expected[1].startChar);
  assertEquals(JSON.parse(chunks[0].vector), [expected[0].text.length]);
});

Deno.test("indexText - resumes after the chunks already stored", async () => {
  const { store, chunks } = memoryStore();
  let calls = 0;
  const failsOnSecond = (t: string) =>
    ++calls === 2 ? Promise.reject(new Error("ollama down")) : embed(t);

  await assertRejects(() => indexText(text, 100, store, failsOnSecond));
  assertEquals(chunks.length, 1);

  let resumed = 0;
  await indexText(text, 100, store, (t) => {
    resumed++;
    return embed(t);
  });
  assertEquals(resumed, chunkText(text).length - 1);
  assertEquals(chunks.map((c) => c.chunkIndex), chunkText(text).map((_, i) => i));
});

Deno.test("indexText - stops at the chunk limit", async () => {
  const { store, chunks } = memoryStore();

  await indexText(text, 2, store, embed);

  assertEquals(chunks.length, 2);
});

Deno.test("indexText - stops and reports it when the document is deleted", async () => {
  const memory = memoryStore();

  const indexed = await indexText(text, 100, memory.store, (t) => {
    memory.delete();
    return embed(t);
  });

  assertEquals(indexed, false);
  assertEquals(memory.chunks.length, 1);
});
