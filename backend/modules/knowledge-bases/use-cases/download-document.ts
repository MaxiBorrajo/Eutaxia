import { findDocumentOrThrow } from "../lib/find-or-throw.ts";
import { readDocumentFile } from "../lib/storage.ts";
import type { KnowledgeBaseDeps } from "../types.ts";

export interface DocumentDownload {
  bytes: Uint8Array;
  mimeType: string;
  fileName: string;
}

/** The original file, as it was uploaded. */
export async function downloadDocument(
  deps: KnowledgeBaseDeps,
  id: number,
): Promise<DocumentDownload> {
  const document = await findDocumentOrThrow(deps, id);
  return {
    bytes: await readDocumentFile(deps.dataDir, document.storagePath),
    mimeType: document.mimeType,
    fileName: document.originalName,
  };
}
