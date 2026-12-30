import { CircleAlert, RotateCw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { FileKindIcon } from "@/features/chats/components/FileKindIcon";
import { formatSize } from "@/features/chats/lib/fileKind";
import { cn } from "@/lib/utils";
import { documentProgress } from "../lib/labels";
import type { KnowledgeDocument } from "../types";

interface DocumentRowProps {
  document: KnowledgeDocument;
  onOpen: () => void;
  onRetry: () => void;
  onDelete: () => void;
}

export function DocumentRow({ document, onOpen, onRetry, onDelete }: DocumentRowProps) {
  const { label, percent } = documentProgress(document);
  const failed = document.status === "failed";
  const empty = document.status === "ready" && document.chunks.total === 0;

  return (
    <li className="group flex items-center gap-3 rounded-md px-2 py-1.5 hover:bg-muted/50">
      <FileKindIcon attachment={document} className="size-8" />
      <div className="min-w-0 flex-1">
        <button
          type="button"
          onClick={onOpen}
          className="block max-w-full truncate text-left text-sm hover:underline focus-visible:underline outline-none"
          title={`Open ${document.originalName}`}
        >
          {document.originalName}
        </button>
        <div
          className={cn(
            "flex items-center gap-1.5 font-mono text-xs text-muted-foreground",
            failed && "text-destructive",
            empty && "text-warning",
          )}
        >
          {(failed || empty) && <CircleAlert className="size-3 shrink-0" />}
          <span className="truncate" title={document.error ?? undefined}>
            {formatSize(document.sizeBytes)} · {failed && document.error ? document.error : label}
          </span>
        </div>
        {document.status === "pending" && percent !== null && (
          <Progress value={percent} className="mt-1 h-1" />
        )}
      </div>
      {failed && (
        <Button variant="outline" size="xs" onClick={onRetry} title="Index this file again">
          <RotateCw />
          Retry
        </Button>
      )}
      <Button
        variant="ghost"
        size="icon-xs"
        onClick={onDelete}
        title={`Remove ${document.originalName}`}
        className="text-muted-foreground opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
      >
        <Trash2 />
      </Button>
    </li>
  );
}
