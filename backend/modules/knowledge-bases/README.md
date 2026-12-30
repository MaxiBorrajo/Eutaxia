# Knowledge bases (plan)

> Status: **phases 1–4 implemented** (shared retrieval code, backend module and API, plugin integration, frontend). Phase 5 is still a plan. This document is the implementation plan, updated with what implementing it showed.

A knowledge base is a set of files about one topic (for example, a university subject such as *Concurrent Programming*) that the agent can answer from. Files are grouped into sources with a priority, so the agent answers from the most authoritative material first:

| Priority | Example source | Meaning |
|---|---|---|
| 1 — high | Lecture slides | Use this first |
| 2 — medium | Textbook | Use only if nothing relevant is found in priority 1 |
| 3 — low | Practice sheets, student notes | Last resort |

Three fixed levels. They are not configurable.

The feature has two parts with separate responsibilities:

1. **The `knowledge-bases` module** owns the data: creating bases, uploading files, **indexing them once at upload time**, searching, exporting and importing.
2. **The `knowledge-search` plugin** only reads: once activated and pointed at a base, the agent can query it. The plugin never indexes anything, so a question never waits on indexing.

```
Knowledge base module (modules/knowledge-bases/)
  ├─ UI: create a base, add sources with a priority, upload files,
  │  see indexing progress, open the original files, try a search
  ├─ SQLite: bases, sources, documents, chunks + embeddings
  └─ cascade search by priority
        ▲
        │  ctx.searchKnowledge(kbId, query)
        │
Plugin "knowledge-search" (plugins/knowledge-search/)
  └─ configured with one base; the agent calls it to answer
```

---

## 1. Data model (Drizzle, next migration)

```
knowledge_bases      id, name, description, embeddingModel, createdAt, updatedAt
knowledge_sources    id, kbId → knowledge_bases, name, priority (1 | 2 | 3)
knowledge_documents  id, sourceId → knowledge_sources, originalName, mimeType, sizeBytes,
                     storagePath, extractedTextPath, sha256, scan, totalChunks, error,
                     createdAt, indexedAt
knowledge_chunks     documentId → knowledge_documents, chunkIndex, startChar, text, vector
                     PK (documentId, chunkIndex)
```

- Modeled after `attachments` / `attachment_chunks` (`infrastructure/db/schema/attachments.ts`), with `onDelete: "cascade"` on every foreign key. Migration `0019_knowledge_bases`.
- `embeddingModel` is stored **per base**: search must embed the query with the same model the chunks were embedded with, and import checks it.
- `sha256` skips a file that is already in the base: the upload lists it as skipped, naming the copy already there.
- `indexedAt` stays null until every chunk is stored, the same rule attachments use.
- There is no `status` column: the status is derived. `error` set → `failed`, `indexedAt` set → `ready`, otherwise `pending`. `error` is cleared when the file is tried again.
- `scan` holds the OCR progress of scanned pages and images, the same as in attachments, so a scanned textbook can be searched.
- `totalChunks` is known once the text is extracted; with the chunks stored so far it gives the progress. A ready file with 0 chunks had no text.
- Original files are kept in `~/.eutaxia/storage/knowledge/<kbId>/` and are **always kept**: they can be opened from the UI and are part of every export. The extracted text goes in `extracted/` inside that folder.

## 2. Shared retrieval code (`core/retrieval/`)

Attachments already chunk, embed and search files, but that code is tied to a chat (`findByChatId`). Move the generic parts to `core/retrieval/` without changing attachment behavior:

| Piece | Comes from |
|---|---|
| `chunkText()` | `core/attachments/attachment-index.ts` |
| Text extraction (PDF, Office, Excel, OCR) | `attachmentText()` in `core/attachments/build-attachment-content.ts` |
| Hybrid scoring (cosine + keyword overlap + thresholds) | `core/attachments/attachment-retrieval.ts` |
| **One indexing queue** | `scheduleAttachmentIndexing()` becomes a generic queue that both modules enqueue into, so Ollama is never asked to embed for two queues at once |

- `MAX_CHUNKS_PER_FILE = 500` stays for attachments. Knowledge bases get their own, higher limit (around 5000), since a whole textbook needs it.
- On startup, documents with `indexedAt = null` are re-queued. Chunking is deterministic, so indexing resumes where it stopped.

All existing attachment tests must keep passing after this step.

**PDFs made with LaTeX.** Beamer slides come out of the text layer with accents as glyphs of their own ("sem´aforo d´ebil"), the footline after every slide ("Programaci´on concurrente Sem´aforos", 379 times in one base) and every overlay step of a slide as one more page. `extraction/pdf-cleanup.ts` joins the accents and leaves out running headers and footers (the same line opening or closing more than half the pages, and bare page numbers). It also drops pages whose every line is on the next page too, which loses no text. On 14 course PDFs this cut 93 chunks to 62. Attachments get the same cleanup. Files indexed before it get it with `POST /:id/reindex` (the ⟳ button in the base's header).

**As implemented:** `core/retrieval/` holds `chunking.ts`, `indexing.ts` (`indexText()` and the one indexing queue), `ranking.ts`, `serial-queue.ts` and `extraction/`. `extraction/` has the MIME types, the PDF/Office/Excel extractors, scanned content, `extractDocument()` / `documentText()`, and OCR with one shared Tesseract queue. Attachments are thin wrappers over it.

## 3. Backend module

```
modules/knowledge-bases/
  router.ts
  types.ts
  use-cases/
    create-knowledge-base.ts     list-knowledge-bases.ts      get-knowledge-base.ts
    update-knowledge-base.ts     delete-knowledge-base.ts
    add-source.ts                update-source.ts             delete-source.ts
    upload-documents.ts          delete-document.ts           download-document.ts
    retry-document.ts            get-indexing-status.ts
    search-knowledge-base.ts
    export-knowledge-base.ts     import-knowledge-base.ts
  lib/
    indexing.ts                  extract → OCR if needed → embed; resumes; resumeIndexing() on startup
    deps.ts                      wires the repository, Ollama and the shared queues
    storage.ts  dto.ts  clean-input.ts  find-or-throw.ts
infrastructure/db/repositories/knowledge-base-repository.ts
```

Routes, mounted at `/api/knowledge-bases` in `bootstrap/create-app.ts`:

| Method | Path | Purpose |
|---|---|---|
| `GET` / `POST` | `/` | List / create bases |
| `GET` / `PATCH` / `DELETE` | `/:id` | Read / rename / delete a base |
| `POST` | `/:id/sources` | Add a source with a priority |
| `PATCH` / `DELETE` | `/sources/:id` | Rename, change priority, delete |
| `POST` | `/sources/:id/documents` | Upload files (multipart, field `files`); they are queued for indexing |
| `GET` | `/documents/:id/file` | Download the original file (`?inline=1` opens it) |
| `POST` | `/documents/:id/retry` | Queue a failed file again (for example once Ollama is running) |
| `DELETE` | `/documents/:id` | Remove a file and its chunks |
| `GET` | `/:id/status` | Indexing progress per document (chunks done / total) |
| `POST` | `/:id/reindex` | Read and embed every file again from its original; refused while one is still indexing |
| `POST` | `/:id/search` | Run a search (used by the UI's search preview) |
| `POST` | `/:id/export` | Write a `.eutaxia-kb` file to Downloads |
| `POST` | `/import` | Import a `.eutaxia-kb` file |

Upload saves the files and returns right away. Each file is listed as added or skipped with the reason: a duplicate, an unsupported type, or over 200MB. The text is extracted in the background, inside the indexing job. A file with scanned pages goes through OCR first and is indexed when OCR finishes. A failure is kept in the document's `error`.

## 4. Cascade search

```
noise = median similarity of the query to up to 300 random chunks of the base
words = for each chunk of the base, the share of the query's rare-word weight it holds
for priority in 1, 2, 3:
  score each chunk of that priority: its similarity minus the noise
  a chunk matches if its score is at least MIN_SCORE (0.10)
                  or its words share is at least MIN_COVERAGE (0.5)
  if any chunk matches:
    return the top k matches of this priority, ordered by both rankings, and stop
return "no results"
```

- **Why the noise, not a fixed threshold.** With `nomic-embed-text`, unrelated Spanish text scores about 0.50–0.61 against any question, and real matches 0.66–0.84. A question in English about Spanish material matched at 0.58, below some unrelated questions. A fixed threshold either lets everything through, which stops the cascade at priority 1, or drops answers. Measured on course material with 14 matching and 8 unrelated questions, matches stood at least 0.10 above the base's median and unrelated questions at most 0.07. With fewer than 8 chunks the median is meaningless, so a fixed noise level of 0.57, measured for this model, is used instead.
- Padding the median with unrelated reference passages was tried and made it worse: those passages pull the noise down, so any chunk from the same field clears it.
- **Why words too.** Meaning alone misses a slide that differs from its neighbors by a word or two. In a base of 14 slide decks and practice sheets on concurrency, "¿qué es un semáforo fuerte y uno débil?" ranked the slide on strong and weak semaphores 10th, below exercise sheets that say "semáforo" all over. Nothing cleared the threshold, so the search answered "no results". The words "fuerte" and "débil" find it. Plain keyword overlap had been dropped because in Spanish common words such as "cómo" or "funciona" match on their own. So each word weighs by how few chunks of the base have it (`core/retrieval/lexical.ts`): "concurrente", which is on every slide, weighs almost nothing. Grammar and the way people phrase a question about their course ("en la materia", "explicame la diferencia") are left out. A query word no chunk has weighs the most, so a question about something the material lacks ("¿qué es el algoritmo de Dijkstra?") stays below the threshold even when some of its words match. Matching ignores accents, case and plurals.
- **Why 0.10, not 0.085.** At 0.085, exercise sheets about everyday things (a bathroom, a ferry, a club door) matched unrelated questions such as "¿quién ganó el mundial?". Words now find what meaning alone misses, so meaning can be held to more. Measured on that base, with the agent's real queries, 16 other course questions and 10 unrelated ones: before, 11 of 18 found and 4 of 10 false hits; now, 17 of 18 found and 2 of 10 false hits. Both remaining false hits only just clear the threshold, and one of them ("Dijkstra") is from the same field.
- Matches are ordered by reciprocal rank fusion of the two rankings (k = 60), within their priority. A hit's `score` is still its meaning's margin over the noise, so one found by its words alone can be below MIN_SCORE, or negative. Attachments keep their own scoring unchanged.
- "No results" is returned explicitly so the plugin can tell the model the material does not cover the question, instead of letting it make something up.
- Each hit carries `{ text, priority, sourceName, documentId, documentName, startChar, score }`. `score` is how far above the noise the hit is. `documentId` lets the UI open the original file a hit came from. The result also lists `pendingDocuments`, the files not fully indexed yet.
- Similarity is computed in JS over all chunks of a priority, as attachments do today. That is enough for a few thousand chunks per base. If it gets slow, add an FTS5 prefilter.
- `MIN_SCORE` and the noise level depend on the embedding model. Check them with `SearchPreview` (phase 4) on a real base, and again before switching models (section 8).

## 5. Plugin integration

### `BeeContext.searchKnowledge`

In `core/microkernel/bee-plugin.ts`:

```ts
searchKnowledge(
  kbId: string,
  query: string,
  opts?: { limit?: number },
): Promise<KnowledgeSearchResult>;
```

- `KnowledgeHit` and `KnowledgeSearchResult` are defined in `bee-plugin.ts` too, and `modules/knowledge-bases/types.ts` re-exports them. Every plugin keeps its own copy of `bee-plugin.ts`, which must match the core one, so the types a plugin sees have to live there.
- `kbId` is text because it comes from the plugin's config. An id that is not a whole number is "Knowledge base not found."
- It rejects with a readable message (the base was deleted, the embedding model is missing). The plugin passes that message on to the model.
- **Bundled plugins:** `buildContext()` calls `kernel.searchKnowledge()`. Knowledge bases live in a module, so `main.ts` hands the kernel their search with `kernel.setKnowledgeSearch(createPluginKnowledgeSearch(deps))` (`modules/knowledge-bases/lib/plugin-search.ts`).
- **External plugins:** `plugin-runner.ts` posts to the `search-knowledge` callback (`modules/external-plugin-callbacks/use-cases/search-knowledge.ts`), which calls the same `kernel.searchKnowledge()`. Unlike `get-config`, a failure reaches the plugin with its message.

### Config fields picked from a list

`PluginConfigField` gets back what commit `b8a09d9` had, plus a list the app fills in:

- `options`: a fixed list to pick from.
- `optionsFrom: "knowledge-bases"`: a list the app fills in each time the config is read, so a base created after the plugin loaded can be picked. It has to be a name, not a function, because external plugins send their fields as JSON. Each list is one entry in `modules/plugin-config/option-sources.ts`; a name this version does not know gives an empty list.
- `description`: one line under the field.
- Saving checks the value against the list. A saved value that is no longer listed, such as a deleted base, shows as unset.
- `PluginConfigDialog` shows a field with a list as a dropdown that saves as soon as something is picked.

### Plugin `plugins/knowledge-search/` (`knowledge_search`)

- `configFields`: `KNOWLEDGE_BASE`, picked from `optionsFrom: "knowledge-bases"`. It is read on every call, so changing the base needs no restart.
- `schema`: `{ query: string }`.
- Off on a fresh install (`OFF_BY_DEFAULT_PLUGINS`): it does nothing until a base is chosen, and every active tool is sent with each request.
- Output, for example:
  ```
  Excerpts from the knowledge base for '¿Qué es un rendezvous?':

  [Medium priority · Textbook · Capítulo 7 - Pasaje de mensajes.txt]
  ...excerpt...

  Answer from these excerpts and cite the file each fact comes from, ...
  No higher-priority source covers this: these excerpts come from a medium-priority source. Say so in your answer.
  ```
  - No hits: says the material does not cover the question, and that an answer given anyway must say it does not come from the material.
  - Files still indexing: adds a note that the results may be incomplete, naming up to 5 files.
  - No base chosen, or a failed search: says so and asks the user to choose a base in the plugin's settings.
- `executionTests` search the base chosen in the settings, so they pass once one is chosen. They accept either excerpts or "nothing about"; the error cases check empty input.
- **Limitation:** the `description` is fixed, so Scout does not know the subject of the chosen base. It picks the tool when the user mentions their material, notes or slides, but may answer a plain subject question ("¿qué es un semáforo?") from its own knowledge. Naming the base's subject in the description would need the plugin to read the base's name and description, for example through a `getKnowledgeBase(kbId)` in `BeeContext`.
- LLM eval: 7 routing and abstention cases in `tests/llm-eval/cases.ts`; the routing eval registers the plugin.

## 6. Export and import (`.eutaxia-kb`)

A `.eutaxia-kb` file is a zip. Because embeddings are stored with it, the person who imports it can use the base right away, without re-indexing.

```
manifest.json    { formatVersion, name, description, embeddingModel, dimensions,
                   chunkChars, sources: [{ name, priority }], createdAt }
documents.json   [{ id, sourceIndex, originalName, mimeType, sha256, path }]
chunks.jsonl     { documentId, chunkIndex, startChar, text, vector }   one line per chunk
files/           original files, always included, grouped by source
  01-lecture-slides/Class 04 - Semaphores.pdf
  02-textbook/...
```

- Original files are always included, so the base can be browsed as plain files: unzip it and the material is there, organized by source and priority.
- Vectors are stored as base64 `Float32Array` (about 3 KB per 768-dimension vector instead of about 7 KB as JSON).
- **Import:**
  - If the manifest's embedding model is installed in Ollama, import chunks as they are. The base is ready immediately.
  - If it is not installed, offer to pull it (the `downloads` module already does this) or to re-index from the included originals with the local default model.
  - Reject an unknown `formatVersion` with a clear message.
- **Copyright:** since originals are always included, sharing a base shares its files. Worth keeping in mind with textbooks.

## 7. Frontend (`frontend/src/features/knowledge-bases/`)

```
api/          CRUD, uploadDocuments, getStatus, search, export, import, openDocument
components/
  KnowledgeBasesManager.tsx   list of bases + import
  KnowledgeBaseDetail.tsx     the three priority levels with their sources, drop zone per source,
                              file list with indexing progress, click a file to open it
  SearchPreview.tsx           try a question and see which excerpts come back, from which
                              priority and file (useful to tune thresholds and descriptions)
hooks/
  useIndexingStatus.ts        polls status while any document is pending
types.ts
```

Follows `frontend/src/DESIGN.md` and the existing shadcn components. No new dependencies.

**As implemented:** knowledge bases are a third view in the `ViewSwitcher`, next to chats and executions. The sidebar lists the bases (rename and delete from there), and with none selected the view shows the form that creates one. `KnowledgeBasesContext` holds the list, like `ExecutionsContext`. The detail has two tabs, *Sources* (the three priorities, each source with its files and drop zone) and *Try a search* (`SearchPreview`). Files can be chosen or dropped one by one or as a whole folder, subfolders included (`lib/pickFiles.ts`). Before anything is uploaded, `UploadReviewDialog` lists them, each named after its path inside the folder (`Unidad 1/Clase 04.pdf`), and any name can be changed; the extension stays. Types that cannot be read are left out there, and the upload goes in requests of at most 10 files and 100MB. `hooks/useKnowledgeBase.ts` loads the base and polls `/status` every 2 s while a file is pending. `DocumentPreviewDialog` shows PDFs, images and text inside the app; other files download. Import and export wait for phase 5.

## 8. Embedding model

- **For now:** use the existing default, `nomic-embed-text` (`core/memory/embeddings.ts`).
- **Later, to evaluate:** material in Spanish may retrieve better with a multilingual model such as `bge-m3`. Options:
  - Compare both with `SearchPreview` on a real base before deciding.
  - Ask for the file's language at upload time and pick the model from it. If documents in one base end up with different models, `embeddingModel` moves from the base to the document, and search embeds the query once per model in use and scores each group with its own query vector. The cascade does not change.

## 9. Tests

**Unit tests**, in `backend/tests/unit/` mirroring the code path. Inject a fake `Embed` function so no test depends on Ollama. Cover:

- Cascade:
  - priority 1 has a hit, so priority 2 is never used;
  - priority 1 has nothing, so the search falls through to 2;
  - nothing anywhere returns "no results".
- Indexing resumes after an interruption, and re-uploading an identical file (same `sha256`) is skipped.
- Exporting and then importing returns the same search results. A missing embedding model gives the expected error. The original files survive the round trip.
- Plugin: output format and the "still indexing" notice (`tests/unit/plugins/knowledge-search/`). Also covered: config lists, the external callback and the kernel's delegation.

**LLM eval:** add cases to `tests/llm-eval/cases.ts` checking that Scout picks `knowledge-search` for subject questions and abstains otherwise.

## 10. Phases

| Phase | Scope | Estimate |
|---|---|---|
| 1 | Move shared code to `core/retrieval/` and unify the indexing queue (attachment tests still green) | 1–2 days |
| 2 | Schema, migration, repository, upload, indexing, cascade search, routes | 3–4 days |
| 3 | `searchKnowledge` in `BeeContext` (bundled + external), dynamic config options, the plugin | 2 days |
| 4 | Frontend: bases, sources, uploads with progress, open files, search preview | 3 days |
| 5 | `.eutaxia-kb` export and import | 2 days |
| Later | Chat mode with a pinned base (retrieve on every message, without going through the plugin) | separate |

Phases 1–3 already make the feature usable through the API. Phase 4 makes it usable for anyone.

**Coordination:** phase 3 changed `plugin-runner.ts` (a new `searchKnowledge` in its context), which `fix/packaged-plugin-host` also changes (how the callback URL is read). The changes are in different places of the file.
