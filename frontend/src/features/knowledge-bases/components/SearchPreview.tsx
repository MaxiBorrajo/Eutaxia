import { useState } from "react";
import { CircleAlert, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LogoLoader } from "@/components/Logo";
import { searchKnowledgeBase } from "../api/knowledgeBases";
import { PRIORITY_LABELS } from "../lib/labels";
import type { KnowledgeHit, KnowledgeSearchResult } from "../types";

/** The backend's own message (the embedding model is missing, for example), else the request's. */
function errorMessage(error: unknown): string {
  const data = (error as { response?: { data?: { errors?: string[] } } })?.response?.data;
  return data?.errors?.join(" ") ?? (error as Error)?.message ?? "The search failed.";
}

interface SearchPreviewProps {
  kbId: number;
  onOpenDocument: (hit: KnowledgeHit) => void;
}

/** Ask what the agent would ask and see which excerpts come back, from which priority and file. */
export function SearchPreview({ kbId, onOpenDocument }: SearchPreviewProps) {
  const [query, setQuery] = useState("");
  const [searchedFor, setSearchedFor] = useState("");
  const [result, setResult] = useState<KnowledgeSearchResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSearching, setIsSearching] = useState(false);

  async function handleSearch(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = query.trim();
    if (!trimmed || isSearching) return;
    setIsSearching(true);
    setError(null);
    try {
      const { data } = await searchKnowledgeBase(kbId, trimmed);
      setResult(data ?? null);
      setSearchedFor(trimmed);
    } catch (err) {
      setResult(null);
      setError(errorMessage(err));
    } finally {
      setIsSearching(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={handleSearch} className="flex items-center gap-2">
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Ask what you would ask the agent, for example: what is a semaphore?"
          aria-label="Question to search for"
          disabled={isSearching}
        />
        <Button type="submit" disabled={!query.trim() || isSearching}>
          {isSearching ? <LogoLoader /> : <Search />}
          Search
        </Button>
      </form>

      {error && (
        <p className="flex items-start gap-2 text-sm text-destructive">
          <CircleAlert className="mt-0.5 size-4 shrink-0" />
          {error}
        </p>
      )}

      {result && result.pendingDocuments.length > 0 && (
        <p className="flex items-start gap-2 text-xs text-warning">
          <CircleAlert className="mt-0.5 size-3.5 shrink-0" />
          Some files are still indexing, so the results may be incomplete:{" "}
          {result.pendingDocuments.slice(0, 5).join(", ")}
          {result.pendingDocuments.length > 5 && ` and ${result.pendingDocuments.length - 5} more`}.
        </p>
      )}

      {result && result.hits.length === 0 && (
        <p className="rounded-lg border border-border bg-card p-3 text-sm text-muted-foreground">
          Nothing in this base covers '{searchedFor}'. The agent will say the material doesn't cover it
          instead of answering from it.
        </p>
      )}

      {result && result.hits.length > 0 && (
        <ol className="flex flex-col gap-2" aria-label="Excerpts found">
          {result.hits.map((hit) => (
            <li
              key={`${hit.documentId}:${hit.startChar}`}
              className="rounded-lg border border-border bg-card p-3"
            >
              <div className="mb-1.5 flex items-center gap-2 font-mono text-xs text-muted-foreground">
                <span className="min-w-0 flex-1 truncate">
                  {PRIORITY_LABELS[hit.priority].title} · {hit.sourceName} ·{" "}
                  <button
                    type="button"
                    onClick={() => onOpenDocument(hit)}
                    className="underline underline-offset-2 hover:text-foreground"
                    title={`Open ${hit.documentName}`}
                  >
                    {hit.documentName}
                  </button>
                </span>
                <span title="How far this excerpt's meaning stands above unrelated text. One found by its words alone can be lower.">
                  {hit.score >= 0 ? "+" : ""}
                  {hit.score.toFixed(3)}
                </span>
              </div>
              <p className="line-clamp-6 whitespace-pre-wrap text-sm">{hit.text}</p>
            </li>
          ))}
        </ol>
      )}

      {!result && !error && (
        <p className="text-xs text-muted-foreground">
          The search starts at high priority and only moves down when nothing there matches. Try a few
          questions to see which source answers each one.
        </p>
      )}
    </div>
  );
}
