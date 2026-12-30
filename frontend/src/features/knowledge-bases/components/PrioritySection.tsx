import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { addSource } from "../api/knowledgeBases";
import { PRIORITY_LABELS } from "../lib/labels";
import type { KnowledgeDocument, KnowledgeSource, Priority } from "../types";
import { SourceCard } from "./SourceCard";

interface PrioritySectionProps {
  kbId: number;
  priority: Priority;
  sources: KnowledgeSource[];
  onChanged: () => void;
  onOpenDocument: (document: KnowledgeDocument) => void;
}

export function PrioritySection({
  kbId,
  priority,
  sources,
  onChanged,
  onOpenDocument,
}: PrioritySectionProps) {
  const { title, hint, example } = PRIORITY_LABELS[priority];
  const [isAdding, setIsAdding] = useState(false);
  const [name, setName] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  async function handleAdd(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || isSaving) return;
    setIsSaving(true);
    try {
      await addSource(kbId, { name: trimmed, priority });
      setName("");
      setIsAdding(false);
      onChanged();
    } catch {
      // The request's own error toast says what went wrong.
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <section aria-label={title} className="flex flex-col gap-2">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold">{title}</h3>
          <p className="text-xs text-muted-foreground">{hint}</p>
        </div>
        {!isAdding && (
          <Button variant="outline" size="sm" onClick={() => setIsAdding(true)}>
            <Plus />
            Add source
          </Button>
        )}
      </div>

      {isAdding && (
        <form onSubmit={handleAdd} className="flex items-center gap-2">
          <Input
            value={name}
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => event.key === "Escape" && setIsAdding(false)}
            placeholder={`Source name, ${example}`}
            aria-label={`New ${title.toLowerCase()} source name`}
            autoFocus
            disabled={isSaving}
          />
          <Button type="submit" variant="secondary" size="sm" disabled={!name.trim() || isSaving}>
            Add
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={() => setIsAdding(false)}>
            Cancel
          </Button>
        </form>
      )}

      {sources.length === 0 && !isAdding ? (
        <button
          type="button"
          onClick={() => setIsAdding(true)}
          className="rounded-lg border border-dashed border-border px-3 py-4 text-left text-xs text-muted-foreground outline-none transition-colors hover:bg-muted/50 hover:text-foreground focus-visible:ring-1 focus-visible:ring-ring"
        >
          No sources here yet. Add one, {example}.
        </button>
      ) : (
        sources.map((source) => (
          <SourceCard
            key={source.id}
            source={source}
            onChanged={onChanged}
            onOpenDocument={onOpenDocument}
          />
        ))
      )}
    </section>
  );
}
