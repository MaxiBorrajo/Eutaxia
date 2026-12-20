import type { Embed } from "../../core/retrieval/indexing.ts";
import type { ScanState } from "../../core/retrieval/extraction/scanned-content.ts";
import type { KnowledgeBaseRepository } from "../../infrastructure/db/repositories/knowledge-base-repository.ts";

export type Priority = 1 | 2 | 3;

/** Search order: a lower priority is only used when the ones before it have nothing. */
export const PRIORITIES: readonly Priority[] = [1, 2, 3];

export interface KnowledgeBaseDeps {
  repo: KnowledgeBaseRepository;
  dataDir: string;
  /** Embeds with the given model; tests inject one that needs no Ollama. */
  embedWith: (model: string) => Embed;
  scheduleIndexing?: (documentId: number) => void;
  scheduleRecognition?: (documentId: number) => void;
}

export interface KnowledgeBaseSummaryDto {
  id: number;
  name: string;
  description: string;
  embeddingModel: string;
  sourceCount: number;
  documentCount: number;
  createdAt: number;
  updatedAt: number;
}

export interface KnowledgeBaseDto {
  id: number;
  name: string;
  description: string;
  embeddingModel: string;
  createdAt: number;
  updatedAt: number;
  /** By priority, then by name. */
  sources: KnowledgeSourceDto[];
}

export interface KnowledgeSourceDto {
  id: number;
  kbId: number;
  name: string;
  priority: Priority;
  createdAt: number;
  documents: KnowledgeDocumentDto[];
}

/** `failed` keeps the reason in `error` until the file is tried again. */
export type DocumentStatus = "pending" | "ready" | "failed";

export interface KnowledgeDocumentDto {
  id: number;
  sourceId: number;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: number;
  indexedAt: number | null;
  status: DocumentStatus;
  error: string | null;
  /** `total` is null until the text is extracted; a ready file with 0 had no text. */
  chunks: { done: number; total: number | null };
  /** Progress of OCR on the file's scanned pages and images, if it has any. */
  scan: { status: ScanState["status"]; done: number; total: number } | null;
}

export interface UploadResult {
  documents: KnowledgeDocumentDto[];
  /** Files left out, each with the reason. */
  skipped: { name: string; reason: string }[];
}

export interface KnowledgeHit {
  text: string;
  priority: Priority;
  sourceName: string;
  documentId: number;
  documentName: string;
  startChar: number;
  score: number;
}

export interface KnowledgeSearchResult {
  /** Empty when the material has nothing on the question. */
  hits: KnowledgeHit[];
  /** Files not fully indexed yet: the results may be missing what they hold. */
  pendingDocuments: string[];
}
