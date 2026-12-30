import { useCallback, useEffect, useState } from "react";
import { getIndexingStatus, getKnowledgeBase } from "../api/knowledgeBases";
import type { KnowledgeBase, KnowledgeDocument } from "../types";

export const STATUS_POLL_MS = 2000;

function withDocuments(base: KnowledgeBase, documents: KnowledgeDocument[]): KnowledgeBase {
  return {
    ...base,
    sources: base.sources.map((source) => ({
      ...source,
      documents: documents.filter((d) => d.sourceId === source.id),
    })),
  };
}

/**
 * The base with its sources and files. While any file is still indexing, its
 * progress is polled; polling stops once every file is ready or failed.
 * Mount it again (with a `key`) to switch to another base.
 */
export function useKnowledgeBase(id: string) {
  const [base, setBase] = useState<KnowledgeBase | null>(null);
  const [notFound, setNotFound] = useState(false);

  const reload = useCallback(async () => {
    try {
      const { data } = await getKnowledgeBase(id);
      if (data) setBase(data);
    } catch {
      setNotFound(true);
    }
  }, [id]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const baseId = base?.id;
  const indexing = base?.sources.some((s) => s.documents.some((d) => d.status === "pending")) ?? false;

  useEffect(() => {
    if (baseId === undefined || !indexing) return;
    const timer = setInterval(async () => {
      const { data } = await getIndexingStatus(baseId).catch(() => ({ data: undefined }));
      if (data) setBase((current) => (current ? withDocuments(current, data) : current));
    }, STATUS_POLL_MS);
    return () => clearInterval(timer);
  }, [baseId, indexing]);

  return { base, notFound, indexing, reload };
}
