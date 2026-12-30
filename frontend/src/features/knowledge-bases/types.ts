/** 1 is searched first; 2 and 3 only when the ones before them have nothing. */
export type Priority = 1 | 2 | 3;

export const PRIORITIES: readonly Priority[] = [1, 2, 3];

/** A base as the sidebar lists it. `id` is text, like every sidebar item. */
export interface KnowledgeBaseSummary {
  id: string;
  name: string;
  description: string;
  embeddingModel: string;
  sourceCount: number;
  documentCount: number;
  createdAt: number;
  updatedAt: number;
}

export interface KnowledgeBase {
  id: number;
  name: string;
  description: string;
  embeddingModel: string;
  createdAt: number;
  updatedAt: number;
  /** By priority, then by name. */
  sources: KnowledgeSource[];
}

export interface KnowledgeSource {
  id: number;
  kbId: number;
  name: string;
  priority: Priority;
  createdAt: number;
  documents: KnowledgeDocument[];
}

/** `failed` keeps the reason in `error` until the file is tried again. */
export type DocumentStatus = "pending" | "ready" | "failed";

export interface KnowledgeDocument {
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
  /** OCR progress on the file's scanned pages and images, if it has any. */
  scan: { status: "pending" | "done" | "failed"; done: number; total: number } | null;
}

export interface UploadResult {
  documents: KnowledgeDocument[];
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
  /** How far the excerpt stands above the base's noise. */
  score: number;
}

export interface KnowledgeSearchResult {
  hits: KnowledgeHit[];
  /** Files not fully indexed yet, so the results may be incomplete. */
  pendingDocuments: string[];
}
