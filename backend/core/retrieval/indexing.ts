import { chunkText } from "./chunking.ts";
import { createSerialQueue } from "./serial-queue.ts";

export type Embed = (text: string) => Promise<number[]>;

export interface IndexedChunk {
  chunkIndex: number;
  startChar: number;
  text: string;
  /** The embedding, as JSON. */
  vector: string;
}

/** Where a document's chunks are kept. */
export interface ChunkStore {
  /** Chunks stored so far: indexing resumes after them. */
  countChunks(): Promise<number>;
  /** False once the document is deleted, which stops indexing. */
  exists(): Promise<boolean>;
  addChunk(chunk: IndexedChunk): Promise<void>;
}

/**
 * Embeds and stores the chunks of `text` not stored yet, up to `maxChunks`.
 * Returns false if the document was deleted meanwhile.
 */
export async function indexText(
  text: string,
  maxChunks: number,
  store: ChunkStore,
  embed: Embed,
): Promise<boolean> {
  const chunks = chunkText(text).slice(0, maxChunks);
  for (let i = await store.countChunks(); i < chunks.length; i++) {
    // The user can delete the file while it is being indexed.
    if (!(await store.exists())) return false;
    await store.addChunk({
      chunkIndex: i,
      startChar: chunks[i].startChar,
      text: chunks[i].text,
      vector: JSON.stringify(await embed(chunks[i].text)),
    });
  }
  return true;
}

// Embedding is slow on local hardware (around a second per chunk on a loaded
// machine): two queues embedding at once would only slow each other down.
const indexingQueue = createSerialQueue((key, error) =>
  console.error(`[Indexing] Could not index ${key}:`, error)
);

/** Every module indexes its files through this one queue. */
export function scheduleIndexing(key: string, job: () => Promise<void>): void {
  indexingQueue.schedule(key, job);
}
