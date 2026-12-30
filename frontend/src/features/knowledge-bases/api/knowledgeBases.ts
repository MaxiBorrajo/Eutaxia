import { apiClient } from "../../../lib/apiClient";
import type { ResponseEntity } from "../../../lib/config";
import type {
  KnowledgeBase,
  KnowledgeBaseSummary,
  KnowledgeDocument,
  KnowledgeSearchResult,
  KnowledgeSource,
  Priority,
  UploadResult,
} from "../types";

const BASE = "/api/knowledge-bases";
const quiet = { silenceErrorToast: true };

export async function listKnowledgeBases(): Promise<ResponseEntity<KnowledgeBaseSummary[]>> {
  const { data } = await apiClient.get<ResponseEntity<(Omit<KnowledgeBaseSummary, "id"> & { id: number })[]>>(BASE);
  // The sidebar works with text ids.
  return { ...data, data: data.data?.map((base) => ({ ...base, id: String(base.id) })) };
}

export async function getKnowledgeBase(id: number | string): Promise<ResponseEntity<KnowledgeBase>> {
  return (await apiClient.get(`${BASE}/${id}`)).data;
}

export async function createKnowledgeBase(input: {
  name: string;
  description: string;
}): Promise<ResponseEntity<KnowledgeBase>> {
  return (await apiClient.post(BASE, input)).data;
}

export async function updateKnowledgeBase(
  id: number | string,
  input: { name?: string; description?: string },
): Promise<ResponseEntity<KnowledgeBase>> {
  return (await apiClient.patch(`${BASE}/${id}`, input)).data;
}

export async function deleteKnowledgeBase(id: number | string): Promise<ResponseEntity<undefined>> {
  return (await apiClient.delete(`${BASE}/${id}`)).data;
}

export async function addSource(
  kbId: number,
  input: { name: string; priority: Priority },
): Promise<ResponseEntity<KnowledgeSource>> {
  return (await apiClient.post(`${BASE}/${kbId}/sources`, input)).data;
}

export async function updateSource(
  id: number,
  input: { name?: string; priority?: Priority },
): Promise<ResponseEntity<KnowledgeSource>> {
  return (await apiClient.patch(`${BASE}/sources/${id}`, input)).data;
}

export async function deleteSource(id: number): Promise<ResponseEntity<undefined>> {
  return (await apiClient.delete(`${BASE}/sources/${id}`)).data;
}

export async function uploadDocuments(
  sourceId: number,
  files: File[],
): Promise<ResponseEntity<UploadResult>> {
  const form = new FormData();
  for (const file of files) form.append("files", file);
  return (await apiClient.post(`${BASE}/sources/${sourceId}/documents`, form)).data;
}

export async function retryDocument(id: number): Promise<ResponseEntity<KnowledgeDocument>> {
  return (await apiClient.post(`${BASE}/documents/${id}/retry`)).data;
}

export async function deleteDocument(id: number): Promise<ResponseEntity<undefined>> {
  return (await apiClient.delete(`${BASE}/documents/${id}`)).data;
}

/** Reads and embeds every file again from its original. */
export async function reindexKnowledgeBase(kbId: number): Promise<ResponseEntity<KnowledgeDocument[]>> {
  return (await apiClient.post(`${BASE}/${kbId}/reindex`)).data;
}

/** Polled while files index, so a failed poll stays quiet and the next one tries again. */
export async function getIndexingStatus(kbId: number): Promise<ResponseEntity<KnowledgeDocument[]>> {
  return (await apiClient.get(`${BASE}/${kbId}/status`, quiet)).data;
}

export async function searchKnowledgeBase(
  kbId: number,
  query: string,
): Promise<ResponseEntity<KnowledgeSearchResult>> {
  return (await apiClient.post(`${BASE}/${kbId}/search`, { query }, quiet)).data;
}

export function documentDownloadUrl(id: number): string {
  return `${apiClient.defaults?.baseURL ?? ""}${BASE}/documents/${id}/file`;
}

/** The file shown in place rather than downloaded (a PDF opens in the viewer). */
export function documentInlineUrl(id: number): string {
  return `${documentDownloadUrl(id)}?inline=1`;
}
