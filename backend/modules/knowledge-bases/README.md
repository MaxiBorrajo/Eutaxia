# Knowledge bases (plan)

> Status: **planned, not implemented yet**. This document is the implementation plan.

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
                     storagePath, extractedTextPath, sha256, status, error,
                     createdAt, indexedAt
knowledge_chunks     documentId → knowledge_documents, chunkIndex, startChar, text, vector
                     PK (documentId, chunkIndex)
```

- Modeled after `attachments` / `attachment_chunks` (`infrastructure/db/schema/attachments.ts`), with `onDelete: "cascade"` on every foreign key.
- `embeddingModel` is stored **per base**: search must embed the query with the same model the chunks were embedded with, and import checks it.
- `sha256` skips re-indexing a file that is already in the base.
- `indexedAt` stays null until every chunk is stored, the same rule attachments use.
- Original files are kept in `~/.eutaxia/storage/knowledge/<kbId>/` and are **always kept**: they can be opened from the UI and are part of every export.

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
    get-indexing-status.ts
    search-knowledge-base.ts
    export-knowledge-base.ts     import-knowledge-base.ts
infrastructure/db/repositories/knowledge-base-repository.ts
```

Routes, mounted at `/api/knowledge-bases` in `bootstrap/create-app.ts`:

| Method | Path | Purpose |
|---|---|---|
| `GET` / `POST` | `/` | List / create bases |
| `GET` / `PATCH` / `DELETE` | `/:id` | Read / rename / delete a base |
| `POST` | `/:id/sources` | Add a source with a priority |
| `PATCH` / `DELETE` | `/sources/:id` | Rename, change priority, delete |
| `POST` | `/sources/:id/documents` | Upload files (multipart); they are queued for indexing |
| `GET` | `/documents/:id/file` | Open or download the original file |
| `DELETE` | `/documents/:id` | Remove a file and its chunks |
| `GET` | `/:id/status` | Indexing progress per document (chunks done / total) |
| `POST` | `/:id/search` | Run a search (used by the UI's search preview) |
| `POST` | `/:id/export` | Write a `.eutaxia-kb` file to Downloads |
| `POST` | `/import` | Import a `.eutaxia-kb` file |

## 4. Cascade search

```
for priority in 1, 2, 3:
  score the chunks of that priority (cosine + keyword overlap)
  if the best score clears the threshold:
    return the top k chunks of this priority and stop
return "no results"
```

- "No results" is returned explicitly so the plugin can tell the model the material does not cover the question, instead of letting it make something up.
- Each hit carries `{ text, priority, sourceName, documentId, documentName, startChar, score }`. `documentId` lets the UI open the original file a hit came from.
- Similarity is computed in JS over all chunks of a priority, as attachments do today. That is enough for a few thousand chunks per base. If it gets slow, add an FTS5 prefilter.

## 5. Plugin integration

### `BeeContext.searchKnowledge`

Add to `core/microkernel/bee-plugin.ts`:

```ts
searchKnowledge(
  kbId: string,
  query: string,
  opts?: { limit?: number },
): Promise<KnowledgeSearchResult>;
```

- **Bundled plugins:** implemented in `buildContext()` in `core/microkernel/eutaxia-microkernel.ts`.
- **External plugins:** a new `search-knowledge` callback in `modules/external-plugin-callbacks/`, mirroring `get-config` and `request-approval`, plus its counterpart in `plugin-runner.ts`.

### Plugin `plugins/knowledge-search/`

- `configFields`: one `knowledgeBase` field whose value is chosen from a **dropdown of the existing bases**.
  - `PluginConfigField` on `main` only has `key`, `label` and `secret`. Commit `b8a09d9` added `options`, but it seems to have been lost in a later refactor. Bring it back, and allow the options to be loaded dynamically from the backend.
- `schema`: `{ query: string }`.
- `description`: specific enough for Scout to pick it for questions about the subject and not for unrelated ones.
- Output: tagged excerpts, for example
  ```
  [High priority · Lecture slides · Class 04 - Semaphores.pdf]
  ...excerpt...
  ```
  followed by an instruction to cite the source and to say so when the answer comes from a medium or low priority source.
- If the base is still being indexed, the plugin answers with what is ready and says the results may be incomplete, like attachments do.
- `selectionTests` and `executionTests`, like every other plugin.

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
- Plugin: output format and the "still indexing" notice.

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

**Coordination:** phase 1 touches `core/attachments/`, and phase 3 touches the external plugin host, which is also being changed in `fix/packaged-plugin-host`. Merge that branch first, or coordinate the changes.
