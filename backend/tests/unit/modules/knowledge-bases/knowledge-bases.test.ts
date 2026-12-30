import { assert, assertEquals, assertRejects, assertStringIncludes } from "@std/assert";
import { join } from "node:path";
import { TextReader, Uint8ArrayWriter, ZipWriter } from "@zip-js/zip-js";
import { AppError } from "../../../../core/api/errors.ts";
import { EMBEDDING_MODEL } from "../../../../core/memory/embeddings.ts";
import { chunkText } from "../../../../core/retrieval/chunking.ts";
import type { WithOcrEngine } from "../../../../core/retrieval/extraction/ocr.ts";
import { initORM } from "../../../../infrastructure/db/orm.ts";
import { KnowledgeBaseRepository } from "../../../../infrastructure/db/repositories/knowledge-base-repository.ts";
import {
  indexDocument,
  recognizeDocument,
  resumeIndexing,
} from "../../../../modules/knowledge-bases/lib/indexing.ts";
import type { KnowledgeBaseDeps, Priority } from "../../../../modules/knowledge-bases/types.ts";
import { createKnowledgeBase } from "../../../../modules/knowledge-bases/use-cases/create-knowledge-base.ts";
import { addSource } from "../../../../modules/knowledge-bases/use-cases/add-source.ts";
import { updateSource } from "../../../../modules/knowledge-bases/use-cases/update-source.ts";
import { uploadDocuments } from "../../../../modules/knowledge-bases/use-cases/upload-documents.ts";
import { deleteDocument } from "../../../../modules/knowledge-bases/use-cases/delete-document.ts";
import { deleteKnowledgeBase } from "../../../../modules/knowledge-bases/use-cases/delete-knowledge-base.ts";
import { retryDocument } from "../../../../modules/knowledge-bases/use-cases/retry-document.ts";
import { getIndexingStatus } from "../../../../modules/knowledge-bases/use-cases/get-indexing-status.ts";
import { getKnowledgeBase } from "../../../../modules/knowledge-bases/use-cases/get-knowledge-base.ts";
import { searchKnowledgeBase } from "../../../../modules/knowledge-bases/use-cases/search-knowledge-base.ts";
import { reindexKnowledgeBase } from "../../../../modules/knowledge-bases/use-cases/reindex-knowledge-base.ts";
import { createPluginKnowledgeSearch } from "../../../../modules/knowledge-bases/lib/plugin-search.ts";

// One axis per topic, so similarity is decided by what the text talks about.
const embed = (text: string) =>
  Promise.resolve([
    /sem[aá]foro/i.test(text) ? 1 : 0,
    /monitor/i.test(text) ? 1 : 0,
    0.01,
  ]);

const reads = (texts: string[]): WithOcrEngine => async (_dataDir, use) => {
  let next = 0;
  return await use(() => Promise.resolve(texts[next++] ?? ""));
};
const cannotStart: WithOcrEngine = () =>
  Promise.reject(new Error("no language data and no internet"));

async function docx(text: string): Promise<BlobPart> {
  const writer = new ZipWriter(new Uint8ArrayWriter(), { useWebWorkers: false });
  await writer.add(
    "word/document.xml",
    new TextReader(`<w:document><w:body><w:p><w:r><w:t>${text}</w:t></w:r></w:p></w:body></w:document>`),
  );
  return (await writer.close()) as BlobPart;
}

async function setup() {
  const dataDir = await Deno.makeTempDir();
  const repo = new KnowledgeBaseRepository(await initORM(dataDir));
  const scheduled = { indexing: [] as number[], recognition: [] as number[] };
  const embeddedWith: string[] = [];
  let embedder = embed;
  const deps: KnowledgeBaseDeps = {
    repo,
    dataDir,
    embedWith: (model) => {
      embeddedWith.push(model);
      return (text) => embedder(text);
    },
    scheduleIndexing: (id) => scheduled.indexing.push(id),
    scheduleRecognition: (id) => scheduled.recognition.push(id),
  };
  const base = await createKnowledgeBase(deps, { name: "Programación Concurrente" });
  const source = async (name: string, priority: Priority) =>
    (await addSource(deps, base.id, { name, priority })).id;
  const upload = async (sourceId: number, name: string, content: BlobPart) => {
    const { documents } = await uploadDocuments(deps, sourceId, [new File([content], name)]);
    return documents[0];
  };
  const addIndexed = async (sourceId: number, name: string, content: BlobPart) => {
    const document = await upload(sourceId, name, content);
    await indexDocument(deps, document.id);
    return document;
  };
  const search = (query: string) => searchKnowledgeBase(deps, base.id, { query });
  const status = async (id: number) =>
    (await getIndexingStatus(deps, base.id)).find((d) => d.id === id)!;
  const useEmbed = (next: typeof embed) => (embedder = next);
  return {
    dataDir, repo, deps, base, scheduled, embeddedWith,
    source, upload, addIndexed, search, status, useEmbed,
  };
}

Deno.test("search - a match in priority 1 answers alone, priority 2 is never used", async () => {
  const { source, addIndexed, search } = await setup();
  const slides = await source("Lecture slides", 1);
  const textbook = await source("Textbook", 2);
  await addIndexed(slides, "Clase 04 - Semáforos.txt", "Un semáforo cuenta permisos.");
  await addIndexed(textbook, "Libro.txt", "El semáforo de Dijkstra.");

  const { hits } = await search("¿qué es un semáforo?");

  assertEquals(hits.map((h) => [h.priority, h.sourceName, h.documentName]), [
    [1, "Lecture slides", "Clase 04 - Semáforos.txt"],
  ]);
  assertEquals(hits[0].text, "Un semáforo cuenta permisos.");
});

Deno.test("search - nothing in priority 1 falls through to priority 2", async () => {
  const { source, addIndexed, search } = await setup();
  const slides = await source("Lecture slides", 1);
  const textbook = await source("Textbook", 2);
  await addIndexed(slides, "Clase 05.txt", "Los monitores encapsulan el estado.");
  const book = await addIndexed(textbook, "Libro.txt", "El semáforo de Dijkstra.");

  const { hits } = await search("semáforo");

  assertEquals(hits.map((h) => [h.priority, h.documentId]), [[2, book.id]]);
});

Deno.test("search - nothing anywhere gives no hits", async () => {
  const { source, addIndexed, search } = await setup();
  await addIndexed(await source("Slides", 1), "a.txt", "Los monitores.");
  await addIndexed(await source("Notes", 3), "b.txt", "Un semáforo.");

  assertEquals(await search("zzz"), { hits: [], pendingDocuments: [] });
});

Deno.test("search - text that only shares the language with the question does not stop the fall-through", async () => {
  const { source, addIndexed, search, useEmbed } = await setup();
  // Every text shares an axis, as text in one language does with a real model.
  useEmbed((text) => Promise.resolve([/sem[aá]foro/i.test(text) ? 1 : 0, 0, 1]));
  const slides = await source("Lecture slides", 1);
  for (let i = 0; i < 8; i++) await addIndexed(slides, `clase-${i}.txt`, `Tema ${i} de la materia.`);
  await addIndexed(await source("Textbook", 2), "libro.txt", "El semáforo de Dijkstra.");

  const { hits } = await search("semáforo");

  assertEquals(hits.map((h) => [h.priority, h.documentName]), [[2, "libro.txt"]]);
});

Deno.test("search - a source moved to a higher priority answers first", async () => {
  const { deps, source, addIndexed, search } = await setup();
  await addIndexed(await source("Slides", 1), "a.txt", "Un semáforo.");
  const notes = await source("Notes", 3);
  await addIndexed(notes, "b.txt", "El semáforo binario.");

  await updateSource(deps, notes, { priority: 1 });

  assertEquals((await search("semáforo")).hits.length, 2);
});

Deno.test("search - embeds the query with the base's model and lists files still indexing", async () => {
  const { source, upload, addIndexed, search, embeddedWith } = await setup();
  const slides = await source("Slides", 1);
  await addIndexed(slides, "a.txt", "Un semáforo.");
  await upload(slides, "pendiente.txt", "Otro semáforo.");

  const { hits, pendingDocuments } = await search("semáforo");

  assertEquals(hits.length, 1);
  assertEquals(pendingDocuments, ["pendiente.txt"]);
  assert(embeddedWith.every((model) => model === EMBEDDING_MODEL));
});

Deno.test("search - the question's rare words find the slide that meaning alone does not single out", async () => {
  const { source, addIndexed, search } = await setup();
  const slides = await source("Slides", 1);
  // Every slide is about semaphores, so by meaning they all look the same.
  for (let i = 0; i < 8; i++) {
    await addIndexed(slides, `ejercicio-${i}.txt`, `Ejercicio ${i}: resolver con semáforos.`);
  }
  await addIndexed(slides, "Clase 04.txt", "Semáforos fuertes: usan una cola, así que no hay starvation.");

  const { hits } = await search("¿Qué es un semáforo fuerte?");

  assertEquals(hits.map((h) => h.documentName), ["Clase 04.txt"]);
  assertEquals(await search("¿Qué es el algoritmo de Dijkstra?"), { hits: [], pendingDocuments: [] });
});

Deno.test("search - an empty question is refused", async () => {
  const { search } = await setup();
  await assertRejects(() => search("  "), AppError, "Write what to search for");
});

Deno.test("plugin search - finds the base by the id the plugin's config holds", async () => {
  const { deps, base, source, addIndexed } = await setup();
  await addIndexed(await source("Slides", 1), "Clase 04.txt", "Un semáforo cuenta permisos.");
  const searchKnowledge = createPluginKnowledgeSearch(deps);

  const { hits } = await searchKnowledge(String(base.id), "semáforo", { limit: 1 });
  assertEquals(hits.map((h) => h.documentName), ["Clase 04.txt"]);

  for (const kbId of ["", "abc", "1.5", "999999"]) {
    await assertRejects(
      () => searchKnowledge(kbId, "semáforo"),
      AppError,
      "Knowledge base not found.",
    );
  }
});

Deno.test("upload - the same file twice is skipped, naming the copy already there", async () => {
  const { deps, source, upload } = await setup();
  const slides = await source("Slides", 1);
  await upload(slides, "clase.txt", "Un semáforo.");

  const result = await uploadDocuments(deps, slides, [
    new File(["Un semáforo."], "copia.txt"),
    new File(["Otro texto."], "nuevo.txt"),
  ]);

  assertEquals(result.documents.map((d) => d.originalName), ["nuevo.txt"]);
  assertEquals(result.skipped.length, 1);
  assertStringIncludes(result.skipped[0].reason, "already in this knowledge base as 'clase.txt'");
});

Deno.test("upload - an unsupported file is skipped, the rest are queued", async () => {
  const { deps, source, scheduled } = await setup();
  const slides = await source("Slides", 1);

  const result = await uploadDocuments(deps, slides, [
    new File(["x"], "programa.exe"),
    new File(["Un semáforo."], "clase.md"),
  ]);

  assertEquals(result.skipped.map((s) => s.name), ["programa.exe"]);
  assertEquals(scheduled.indexing, [result.documents[0].id]);
  assertEquals(result.documents[0].status, "pending");
});

Deno.test("indexing - a document's text is extracted in the background, not on upload", async () => {
  const { repo, deps, source, upload, search } = await setup();
  const document = await upload(await source("Slides", 1), "clase.docx", await docx("Un semáforo binario."));
  assertEquals((await repo.findDocument(document.id))!.extractedTextPath, null);

  await indexDocument(deps, document.id);

  assertEquals((await search("semáforo")).hits[0].text, "Un semáforo binario.");
});

Deno.test("indexing - resumes after an interruption without repeating chunks", async () => {
  const { deps, repo, source, upload, status, useEmbed } = await setup();
  const content = "semáforo ".repeat(1000);
  const document = await upload(await source("Slides", 1), "largo.txt", content);
  let calls = 0;
  useEmbed((text) => ++calls === 2 ? Promise.reject(new Error("ollama down")) : embed(text));

  await assertRejects(() => indexDocument(deps, document.id), Error, "ollama down");
  const failed = await status(document.id);
  assertEquals([failed.status, failed.error, failed.chunks.done], ["failed", "ollama down", 1]);

  let resumed = 0;
  useEmbed((text) => {
    resumed++;
    return embed(text);
  });
  await indexDocument(deps, document.id);

  const total = chunkText(content).length;
  assertEquals(resumed, total - 1);
  assertEquals(await repo.countChunks(document.id), total);
  const ready = await status(document.id);
  assertEquals([ready.status, ready.error, ready.chunks], ["ready", null, { done: total, total }]);
});

Deno.test("indexing - a scanned file waits for OCR, then becomes searchable", async () => {
  const { deps, repo, source, upload, search, scheduled } = await setup();
  const image = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
  const document = await upload(await source("Notes", 3), "pizarron.png", image);

  await indexDocument(deps, document.id);
  assertEquals(scheduled.recognition, [document.id]);
  assertEquals(await repo.countChunks(document.id), 0);

  await recognizeDocument(deps, document.id, reads(["semáforo binario"]));
  assertEquals(scheduled.indexing.at(-1), document.id);
  await indexDocument(deps, document.id);

  assertStringIncludes((await search("semáforo")).hits[0].text, "semáforo binario");
});

Deno.test("indexing - OCR that cannot start leaves the file failed, with the reason", async () => {
  const { deps, source, upload, status } = await setup();
  const document = await upload(await source("Notes", 3), "foto.png", new Uint8Array([1, 2, 3]));
  await indexDocument(deps, document.id);

  await recognizeDocument(deps, document.id, cannotStart);

  const { status: state, error } = await status(document.id);
  assertEquals(state, "failed");
  assertStringIncludes(error!, "Its scanned pages could not be read");
});

Deno.test("indexing - a file that cannot be read is failed, with the reason", async () => {
  const { deps, source, upload, status } = await setup();
  const document = await upload(await source("Slides", 1), "roto.pdf", "not a pdf");

  await assertRejects(() => indexDocument(deps, document.id));

  const { status: state, error } = await status(document.id);
  assertEquals(state, "failed");
  assertStringIncludes(error!, "Could not read 'roto.pdf'");
});

Deno.test("retry - a failed file is queued again; one that did not fail is refused", async () => {
  const { deps, source, upload, addIndexed, scheduled, useEmbed } = await setup();
  const slides = await source("Slides", 1);
  const document = await upload(slides, "a.txt", "Un semáforo.");
  useEmbed(() => Promise.reject(new Error("ollama down")));
  await indexDocument(deps, document.id).catch(() => {});
  scheduled.indexing.length = 0;

  const retried = await retryDocument(deps, document.id);

  assertEquals([retried.status, retried.error], ["pending", null]);
  assertEquals(scheduled.indexing, [document.id]);
  useEmbed(embed);
  const ready = await addIndexed(slides, "b.txt", "Otro semáforo.");
  await assertRejects(() => retryDocument(deps, ready.id), AppError, "nothing to retry");
});

Deno.test("reindex - every file is read again from its original; refused while one is indexing", async () => {
  const { deps, base, repo, dataDir, source, upload, addIndexed, scheduled, status } = await setup();
  const slides = await source("Slides", 1);
  const document = await addIndexed(slides, "Clase 04.docx", await docx("Un semáforo."));
  const { extractedTextPath } = (await repo.findDocument(document.id))!;
  scheduled.indexing.length = 0;

  const documents = await reindexKnowledgeBase(deps, base.id);

  assertEquals(documents.map((d) => [d.status, d.chunks]), [["pending", { done: 0, total: null }]]);
  assertEquals(scheduled.indexing, [document.id]);
  await assertRejects(() => Deno.stat(join(dataDir, extractedTextPath!)), Deno.errors.NotFound);
  await indexDocument(deps, document.id);
  assertEquals((await status(document.id)).status, "ready");

  await upload(slides, "pendiente.txt", "Otro semáforo.");
  await assertRejects(() => reindexKnowledgeBase(deps, base.id), AppError, "still being indexed");
});

Deno.test("resume - files not fully indexed are queued again on start-up", async () => {
  const { deps, source, upload, addIndexed, scheduled } = await setup();
  const slides = await source("Slides", 1);
  const pending = await upload(slides, "a.txt", "Un semáforo.");
  const done = await addIndexed(slides, "b.txt", "Otro semáforo.");
  scheduled.indexing.length = 0;

  await resumeIndexing(deps);

  assert(scheduled.indexing.includes(pending.id));
  assert(!scheduled.indexing.includes(done.id));
});

Deno.test("status - pending files have no total yet, ready ones count their chunks", async () => {
  const { deps, base, source, upload, addIndexed } = await setup();
  const slides = await source("Slides", 1);
  const pending = await upload(slides, "a.txt", "Un semáforo.");
  const ready = await addIndexed(slides, "b.txt", "Otro semáforo.");

  const detail = await getKnowledgeBase(deps, base.id);

  const byId = new Map(detail.sources[0].documents.map((d) => [d.id, d]));
  assertEquals(byId.get(pending.id)!.chunks, { done: 0, total: null });
  assertEquals(byId.get(ready.id)!.chunks, { done: 1, total: 1 });
});

Deno.test("delete - a file's chunks and original go with it", async () => {
  const { deps, repo, dataDir, source, addIndexed } = await setup();
  const document = await addIndexed(await source("Slides", 1), "a.txt", "Un semáforo.");
  const { storagePath } = (await repo.findDocument(document.id))!;

  await deleteDocument(deps, document.id);

  assertEquals(await repo.countChunks(document.id), 0);
  await assertRejects(() => Deno.stat(join(dataDir, storagePath)), Deno.errors.NotFound);
});

Deno.test("delete - a base takes its sources, files and folder with it", async () => {
  const { deps, repo, dataDir, base, source, addIndexed } = await setup();
  const document = await addIndexed(await source("Slides", 1), "a.txt", "Un semáforo.");

  await deleteKnowledgeBase(deps, base.id);

  assertEquals(await repo.findDocument(document.id), undefined);
  await assertRejects(
    () => Deno.stat(join(dataDir, "knowledge", String(base.id))),
    Deno.errors.NotFound,
  );
});

Deno.test("sources - a priority outside 1-3 is refused", async () => {
  const { deps, base } = await setup();
  await assertRejects(
    () => addSource(deps, base.id, { name: "Otro", priority: 4 }),
    AppError,
    "Priority must be 1 (high), 2 (medium) or 3 (low)",
  );
});
