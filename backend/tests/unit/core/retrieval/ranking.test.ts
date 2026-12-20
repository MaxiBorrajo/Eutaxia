import { assertEquals } from "@std/assert";
import { rankChunks } from "../../../../core/retrieval/ranking.ts";

const chunk = (text: string, vector: number[]) => ({
  text,
  vector: JSON.stringify(vector),
});

Deno.test("rankChunks - best match first", () => {
  const close = chunk("semáforos", [1, 0.1]);
  const closest = chunk("semáforos binarios", [1, 0]);

  const ranked = rankChunks("pregunta", [1, 0], [close, closest]);

  assertEquals(ranked.map((r) => r.chunk), [closest, close]);
});

Deno.test("rankChunks - nothing close in meaning or wording gives nothing", () => {
  assertEquals(rankChunks("monitores", [1, 0], [chunk("otra cosa", [0, 1])]), []);
});

Deno.test("rankChunks - an exact code the embedding misses still matches", () => {
  const code = chunk("Ejercicio ZAFIRO-77", [0, 1]);

  const ranked = rankChunks("ZAFIRO-77", [1, 0], [code, chunk("otro texto", [0, 1])]);

  assertEquals(ranked.map((r) => r.chunk), [code]);
});

Deno.test("rankChunks - leaves out matches far behind the best one", () => {
  const best = chunk("a", [1, 0]);
  const weak = chunk("b", [0.6, 0.8]);

  assertEquals(rankChunks("q", [1, 0], [weak, best]).map((r) => r.chunk), [best]);
});
