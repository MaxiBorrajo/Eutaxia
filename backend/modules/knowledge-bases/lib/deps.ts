import { embedText } from "../../../core/memory/embeddings.ts";
import { scheduleIndexing } from "../../../core/retrieval/indexing.ts";
import {
  scheduleRecognition,
  withTesseract,
} from "../../../core/retrieval/extraction/ocr.ts";
import type { AppDatabase } from "../../../infrastructure/db/orm.ts";
import { KnowledgeBaseRepository } from "../../../infrastructure/db/repositories/knowledge-base-repository.ts";
import type { KnowledgeBaseDeps } from "../types.ts";
import { indexDocument, recognizeDocument } from "./indexing.ts";

/** Indexing and OCR share the queues every module uses. */
export function createKnowledgeBaseDeps(
  db: AppDatabase,
  dataDir: string,
): KnowledgeBaseDeps {
  const deps: KnowledgeBaseDeps = {
    repo: new KnowledgeBaseRepository(db),
    dataDir,
    embedWith: (model) => (text) => embedText(text, model),
    scheduleIndexing: (id) =>
      scheduleIndexing(`knowledge document ${id}`, () => indexDocument(deps, id)),
    scheduleRecognition: (id) =>
      scheduleRecognition(
        `knowledge document ${id}`,
        () => recognizeDocument(deps, id, withTesseract),
      ),
  };
  return deps;
}
