export const CHUNK_CHARS = 2000;
const CHUNK_OVERLAP_CHARS = 200;

export interface TextChunk {
  startChar: number;
  text: string;
}

function chunkEnd(text: string, start: number): number {
  const limit = start + CHUNK_CHARS;
  if (limit >= text.length) return text.length;
  const earliest = start + CHUNK_CHARS / 2;
  for (const separator of ["\n\n", "\n", ". ", " "]) {
    const found = text.lastIndexOf(separator, limit - separator.length);
    if (found >= earliest) return found + separator.length;
  }
  return limit;
}

/** Deterministic, so an interrupted indexing can resume where it stopped. */
export function chunkText(text: string): TextChunk[] {
  const chunks: TextChunk[] = [];
  let start = 0;
  while (start < text.length) {
    const end = chunkEnd(text, start);
    const chunk = text.slice(start, end);
    if (chunk.trim()) chunks.push({ startChar: start, text: chunk });
    if (end === text.length) break;
    start = end - CHUNK_OVERLAP_CHARS;
  }
  return chunks;
}
