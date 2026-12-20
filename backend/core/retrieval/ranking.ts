// Unrelated text of the same language scores surprisingly high: anything well
// below the best match is noise that buries it.
const MAX_SCORE_BEHIND_BEST = 0.1;
const MIN_SIMILARITY = 0.4;
const MIN_KEYWORD_OVERLAP = 0.5;
const MIN_KEYWORD_LENGTH = 4;

export function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

function keywordsOf(text: string): string[] {
  const words = text.toLowerCase().match(/[\p{L}\p{N}-]+/gu) ?? [];
  return [...new Set(words.filter((w) => w.length >= MIN_KEYWORD_LENGTH))];
}

// Embeddings miss exact identifiers such as an invoice number or a code.
function keywordOverlap(keywords: string[], text: string): number {
  if (keywords.length === 0) return 0;
  const lower = text.toLowerCase();
  return keywords.filter((k) => lower.includes(k)).length / keywords.length;
}

export interface RankedChunk<T> {
  chunk: T;
  score: number;
}

/**
 * The chunks that match the query, best first: close in meaning or sharing
 * most of its words, and not far behind the best match. Empty if none does.
 */
export function rankChunks<T extends { text: string; vector: string }>(
  query: string,
  queryVector: number[],
  chunks: T[],
): RankedChunk<T>[] {
  const keywords = keywordsOf(query);
  const ranked = chunks
    .map((chunk) => {
      const similarity = cosineSimilarity(queryVector, JSON.parse(chunk.vector));
      const overlap = keywordOverlap(keywords, chunk.text);
      return { chunk, similarity, overlap, score: similarity * 0.7 + overlap * 0.3 };
    })
    .filter((r) => r.similarity >= MIN_SIMILARITY || r.overlap >= MIN_KEYWORD_OVERLAP)
    .sort((a, b) => b.score - a.score);
  return ranked
    .filter((r) => r.score >= ranked[0].score - MAX_SCORE_BEHIND_BEST)
    .map(({ chunk, score }) => ({ chunk, score }));
}
