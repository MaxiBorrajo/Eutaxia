import { AppError } from "../../../core/api/errors.ts";
import {
  isSupportedMimeType,
  resolveMimeType,
  SUPPORTED_FORMATS_LABEL,
} from "../../../core/retrieval/extraction/mime-types.ts";
import { toDocumentDto } from "../lib/dto.ts";
import { findSourceOrThrow, touchBase } from "../lib/find-or-throw.ts";
import { saveDocumentFile, sha256Hex } from "../lib/storage.ts";
import type { KnowledgeBaseDeps, UploadResult } from "../types.ts";

// Scanned textbooks run well past what a chat attachment allows.
export const MAX_DOCUMENT_SIZE_BYTES = 200 * 1024 * 1024; // 200MB

/**
 * Saves each file and queues it for indexing, without waiting for it. A file
 * that cannot be added is skipped with the reason; the others still are.
 */
export async function uploadDocuments(
  deps: KnowledgeBaseDeps,
  sourceId: number,
  files: File[],
): Promise<UploadResult> {
  const source = await findSourceOrThrow(deps, sourceId);
  if (files.length === 0) throw new AppError("Choose at least one file.", 400);

  const result: UploadResult = { documents: [], skipped: [] };
  const skip = (name: string, reason: string) => result.skipped.push({ name, reason });
  for (const file of files) {
    const mimeType = resolveMimeType(file.name, file.type || "application/octet-stream");
    if (file.size > MAX_DOCUMENT_SIZE_BYTES) {
      skip(
        file.name,
        `it is ${(file.size / 1024 / 1024).toFixed(1)}MB, over the ${MAX_DOCUMENT_SIZE_BYTES / 1024 / 1024}MB limit.`,
      );
      continue;
    }
    if (!isSupportedMimeType(mimeType)) {
      skip(file.name, `its type (${mimeType}) is not supported. Supported: ${SUPPORTED_FORMATS_LABEL}.`);
      continue;
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const sha256 = await sha256Hex(bytes);
    const existing = await deps.repo.findDocumentBySha256(source.kbId, sha256);
    if (existing) {
      skip(file.name, `it is already in this knowledge base as '${existing.originalName}'.`);
      continue;
    }

    const row = await deps.repo.createDocument({
      sourceId,
      originalName: file.name,
      mimeType,
      sizeBytes: file.size,
      storagePath: await saveDocumentFile(deps.dataDir, source.kbId, bytes, file.name),
      sha256,
      createdAt: Date.now(),
    });
    deps.scheduleIndexing?.(row.id);
    result.documents.push(toDocumentDto(row, 0));
  }

  if (result.documents.length > 0) await touchBase(deps, source.kbId);
  return result;
}
