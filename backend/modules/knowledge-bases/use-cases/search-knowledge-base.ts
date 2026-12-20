import { AppError } from "../../../core/api/errors.ts";
import { cosineSimilarity } from "../../../core/retrieval/ranking.ts";
import { findBaseOrThrow } from "../lib/find-or-throw.ts";
import {
  type KnowledgeBaseDeps,
  type KnowledgeSearchResult,
  PRIORITIES,
} from "../types.ts";

export const DEFAULT_SEARCH_LIMIT = 5;
const MAX_SEARCH_LIMIT = 20;

// Text in the same language scores around 0.55 against any question with
// nomic-embed-text, and an answer in another language can score lower than
// that. So a chunk matches by how far it stands above the rest of the base:
// on course material, answers stood at least 0.10 above it and unrelated
// questions at most 0.07.
export const MIN_SCORE = 0.085;
const NOISE_SAMPLE_SIZE = 300;
// With fewer chunks the median says nothing about the noise: use the level
// measured for nomic-embed-text instead.
const MIN_NOISE_SAMPLE = 8;
const DEFAULT_NOISE = 0.57;

function cleanLimit(value: unknown): number {
  if (value === undefined) return DEFAULT_SEARCH_LIMIT;
  if (!Number.isInteger(value) || (value as number) < 1) {
    throw new AppError("Limit must be a positive whole number.", 400);
  }
  return Math.min(value as number, MAX_SEARCH_LIMIT);
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/**
 * Searches the highest priority first and stops at the first one with a
 * match, so the most authoritative material answers. No hits means the
 * material does not cover the question. A hit's score is how far it stands
 * above the base's noise; it counts from MIN_SCORE.
 */
export async function searchKnowledgeBase(
  deps: KnowledgeBaseDeps,
  kbId: number,
  input: { query?: unknown; limit?: unknown },
): Promise<KnowledgeSearchResult> {
  const base = await findBaseOrThrow(deps, kbId);
  const query = typeof input.query === "string" ? input.query.trim() : "";
  if (!query) throw new AppError("Write what to search for.", 400);
  const limit = cleanLimit(input.limit);

  // Chunks already stored are searched even while the rest of their file is not.
  const pendingDocuments = (await deps.repo.listDocuments(kbId))
    .filter((d) => d.indexedAt === null)
    .map((d) => d.originalName);

  const sample = await deps.repo.sampleChunkVectors(kbId, NOISE_SAMPLE_SIZE);
  if (sample.length === 0) return { hits: [], pendingDocuments };
  const queryVector = await deps.embedWith(base.embeddingModel)(query);
  const similarity = (vector: string) => cosineSimilarity(queryVector, JSON.parse(vector));
  const noise = sample.length >= MIN_NOISE_SAMPLE
    ? median(sample.map(similarity))
    : DEFAULT_NOISE;

  for (const priority of PRIORITIES) {
    const hits = (await deps.repo.findChunksByPriority(kbId, priority))
      .map((chunk) => ({ chunk, score: similarity(chunk.vector) - noise }))
      .filter((r) => r.score >= MIN_SCORE)
      .sort((a, b) => b.score - a.score);
    if (hits.length === 0) continue;
    return {
      hits: hits.slice(0, limit).map(({ chunk, score }) => ({
        text: chunk.text,
        priority,
        sourceName: chunk.sourceName,
        documentId: chunk.documentId,
        documentName: chunk.documentName,
        startChar: chunk.startChar,
        score,
      })),
      pendingDocuments,
    };
  }
  return { hits: [], pendingDocuments };
}
