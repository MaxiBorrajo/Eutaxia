import { assert, assertEquals } from "@std/assert";
import { chunkText } from "../../../../core/retrieval/chunking.ts";

Deno.test("chunkText - covers the whole text, overlapping, and cuts at a paragraph", () => {
  const text = `${"a".repeat(1500)}\n\n${"b ".repeat(1500)}end`;
  const chunks = chunkText(text);

  assert(chunks.length > 1);
  assertEquals(chunks[0].text, `${"a".repeat(1500)}\n\n`);
  assert(chunks[1].startChar < chunks[0].text.length, "chunks overlap");
  for (let i = 1; i < chunks.length; i++) {
    const previousEnd = chunks[i - 1].startChar + chunks[i - 1].text.length;
    assert(chunks[i].startChar <= previousEnd, "no gap between chunks");
  }
  assert(chunks.at(-1)!.text.endsWith("end"));
  assertEquals(chunkText(text), chunks, "same text, same chunks");
});

Deno.test("chunkText - a text without separators still advances", () => {
  assertEquals(chunkText("x".repeat(5000)).length, 3);
  assertEquals(chunkText("   \n "), []);
});
