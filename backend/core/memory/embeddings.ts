import { Ollama, type ProgressResponse } from "ollama";
import { OllamaEmbeddings } from "@langchain/ollama";

export const EMBEDDING_MODEL = "nomic-embed-text";
export const EMBEDDING_DIMENSIONS = 768;

export async function isEmbeddingModelAvailable(
  model: string = EMBEDDING_MODEL,
): Promise<boolean> {
  const ollama = new Ollama();
  const { models } = await ollama.list();
  return models.some((m) => m.name.startsWith(model));
}

export async function* pullEmbeddingModel(): AsyncGenerator<ProgressResponse> {
  const ollama = new Ollama();
  const stream = await ollama.pull({ model: EMBEDDING_MODEL, stream: true });

  for await (const progress of stream) {
    yield progress;
  }
}

export async function ensureEmbeddingModelReady(
  model: string = EMBEDDING_MODEL,
): Promise<void> {
  const available = await isEmbeddingModelAvailable(model);
  if (!available) {
    throw new Error(
      `Embedding model '${model}' is not installed. Run 'ollama pull ${model}' to enable conversation memory and file search.`,
    );
  }
}

const embedders = new Map<string, OllamaEmbeddings>();

function getEmbedder(model: string): OllamaEmbeddings {
  let embedder = embedders.get(model);
  if (!embedder) {
    embedder = new OllamaEmbeddings({ model });
    embedders.set(model, embedder);
  }
  return embedder;
}

export async function embedText(
  text: string,
  model: string = EMBEDDING_MODEL,
): Promise<number[]> {
  await ensureEmbeddingModelReady(model);
  return getEmbedder(model).embedQuery(text);
}
