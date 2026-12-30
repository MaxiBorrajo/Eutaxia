import type { KnowledgeDocument, Priority } from "../types";

export const PRIORITY_LABELS: Record<Priority, { title: string; hint: string; example: string }> = {
  1: {
    title: "High priority",
    hint: "Searched first.",
    example: "for example, the lecture slides",
  },
  2: {
    title: "Medium priority",
    hint: "Searched only when high priority has nothing.",
    example: "for example, the textbook",
  },
  3: {
    title: "Low priority",
    hint: "Last resort.",
    example: "for example, practice sheets or notes",
  },
};

/** What the file is doing, in words, and how far along it is (0 to 100) when that is known. */
export function documentProgress(document: KnowledgeDocument): {
  label: string;
  percent: number | null;
} {
  const { scan, chunks } = document;
  if (document.status === "failed") return { label: "Failed", percent: null };
  if (document.status === "ready") {
    return chunks.total === 0
      ? { label: "No text found", percent: null }
      : { label: `Ready · ${chunks.total} chunks`, percent: null };
  }
  if (scan?.status === "pending" && scan.total > 0) {
    return {
      label: `Reading scanned pages · ${scan.done}/${scan.total}`,
      percent: (scan.done / scan.total) * 100,
    };
  }
  if (chunks.total === null) return { label: "Waiting to be indexed", percent: null };
  return {
    label: `Indexing · ${chunks.done}/${chunks.total} chunks`,
    percent: chunks.total > 0 ? (chunks.done / chunks.total) * 100 : null,
  };
}
