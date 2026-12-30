import { AppError } from "../../../core/api/errors.ts";
import { lexicalCoverage } from "../../../core/retrieval/lexical.ts";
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
// on course material, answers stood at least 0.10 above it. Below that,
// exercise sheets about everyday things (a bathroom, a ferry) matched
// questions about anything.
export const MIN_SCORE = 0.10;
// A chunk also matches when it holds most of the question's rare words.
// Meaning alone misses a slide about weak and strong semaphores among many
// about semaphores; the words "fuerte" and "débil" find it.
export const MIN_COVERAGE = 0.5;
const NOISE_SAMPLE_SIZE = 300;
// With fewer chunks the median says nothing about the noise: use the level
// measured for nomic-embed-text instead.
const MIN_NOISE_SAMPLE = 8;
const DEFAULT_NOISE = 0.57;
// Reciprocal rank fusion: how much the top ranks weigh over the rest.
const FUSION_K = 60;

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

/** Each value's place when sorted from highest, 0 for the highest. */
function ranks(values: number[]): number[] {
  const result = new Array<number>(values.length);
  values
    .map((value, index) => ({ value, index }))
    .sort((a, b) => b.value - a.value)
    .forEach(({ index }, rank) => (result[index] = rank));
  return result;
}

/**
 * Searches the highest priority first and stops at the first one with a
 * match, so the most authoritative material answers. No hits means the
 * material does not cover the question. A chunk matches by meaning (its
 * similarity at least MIN_SCORE above the base's noise) or by its words
 * (MIN_COVERAGE of the question's rare words), and matches are ordered by
 * both. A hit's score is how far its meaning stands above the noise.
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

  // How rare a word is depends on the whole base, not on one priority.
  const byPriority = await Promise.all(
    PRIORITIES.map((priority) => deps.repo.findChunksByPriority(kbId, priority)),
  );
  const coverage = lexicalCoverage(query, byPriority.flat().map((chunk) => chunk.text));

  let offset = 0;
  for (const [p, chunks] of byPriority.entries()) {
    const words = coverage.slice(offset, offset + chunks.length);
    offset += chunks.length;
    const scores = chunks.map((chunk) => similarity(chunk.vector) - noise);
    const scoreRanks = ranks(scores);
    const wordRanks = ranks(words);
    const hits = chunks
      .map((chunk, i) => ({
        chunk,
        score: scores[i],
        matches: scores[i] >= MIN_SCORE || words[i] >= MIN_COVERAGE,
        fused: 1 / (FUSION_K + scoreRanks[i]) + 1 / (FUSION_K + wordRanks[i]),
      }))
      .filter((r) => r.matches)
      .sort((a, b) => b.fused - a.fused);
    if (hits.length === 0) continue;
    return {
      hits: hits.slice(0, limit).map(({ chunk, score }) => ({
        text: chunk.text,
        priority: PRIORITIES[p],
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
