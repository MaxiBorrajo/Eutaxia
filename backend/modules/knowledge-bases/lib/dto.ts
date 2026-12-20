import { scanProgress } from "../../../core/retrieval/extraction/scanned-content.ts";
import type {
  KnowledgeBase,
  KnowledgeDocument,
  KnowledgeSource,
} from "../../../infrastructure/db/repositories/knowledge-base-repository.ts";
import type {
  DocumentStatus,
  KnowledgeBaseDto,
  KnowledgeDocumentDto,
  KnowledgeSourceDto,
} from "../types.ts";

function statusOf(row: KnowledgeDocument): DocumentStatus {
  if (row.error !== null) return "failed";
  return row.indexedAt !== null ? "ready" : "pending";
}

export function toDocumentDto(
  row: KnowledgeDocument,
  chunksDone: number,
): KnowledgeDocumentDto {
  return {
    id: row.id,
    sourceId: row.sourceId,
    originalName: row.originalName,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    createdAt: row.createdAt,
    indexedAt: row.indexedAt,
    status: statusOf(row),
    error: row.error,
    chunks: { done: chunksDone, total: row.totalChunks },
    scan: row.scan ? { status: row.scan.status, ...scanProgress(row.scan) } : null,
  };
}

export function toSourceDto(
  row: KnowledgeSource,
  documents: KnowledgeDocumentDto[],
): KnowledgeSourceDto {
  return {
    id: row.id,
    kbId: row.kbId,
    name: row.name,
    priority: row.priority,
    createdAt: row.createdAt,
    documents,
  };
}

export function toBaseDto(
  row: KnowledgeBase,
  sources: KnowledgeSourceDto[],
): KnowledgeBaseDto {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    embeddingModel: row.embeddingModel,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    sources,
  };
}
