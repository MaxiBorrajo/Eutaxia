import { useRef, useState } from "react";
import { ArrowRightLeft, EllipsisVertical, FileUp, FolderUp, Pencil, Trash2 } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { DeleteConfirmationDialog } from "@/components/DeleteConfirmationDialog";
import { RenameDialog } from "@/components/RenameDialog";
import { LogoLoader } from "@/components/Logo";
import { ACCEPTED_ATTACHMENT_TYPES } from "@/features/chats/api/attachments";
import { reportSuccess, reportWarning } from "@/lib/toastManager";
import { cn } from "@/lib/utils";
import {
  deleteDocument,
  deleteSource,
  retryDocument,
  updateSource,
  uploadDocuments,
} from "../api/knowledgeBases";
import { PRIORITY_LABELS } from "../lib/labels";
import { pickFromDrop, pickFromInput, uploadBatches, type PickedFiles } from "../lib/pickFiles";
import { PRIORITIES, type KnowledgeDocument, type KnowledgeSource, type UploadResult } from "../types";
import { DocumentRow } from "./DocumentRow";
import { UploadReviewDialog } from "./UploadReviewDialog";

interface SourceCardProps {
  source: KnowledgeSource;
  onChanged: () => void;
  onOpenDocument: (document: KnowledgeDocument) => void;
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

const pickButton =
  "flex items-center gap-1 rounded-sm text-foreground underline underline-offset-2 outline-none hover:opacity-80 focus-visible:ring-1 focus-visible:ring-ring";

/** One source: its files, a drop zone to add more, and what can be done with it. */
export function SourceCard({ source, onChanged, onOpenDocument }: SourceCardProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [picked, setPicked] = useState<PickedFiles | null>(null);
  const [uploadProgress, setUploadProgress] = useState<{ done: number; total: number } | null>(null);
  const [isRenaming, setIsRenaming] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [documentToDelete, setDocumentToDelete] = useState<KnowledgeDocument | null>(null);
  const isUploading = uploadProgress !== null;

  /** Shows the picked files to name them; nothing is uploaded until that is confirmed. */
  function review(next: PickedFiles) {
    if (isUploading) return;
    if (next.files.length === 0) {
      if (next.leftOut.length > 0) {
        reportWarning(
          "None of these files can be added",
          `Their type can't be read: ${next.leftOut.slice(0, 5).join(", ")}${next.leftOut.length > 5 ? "…" : ""}.`,
        );
      }
      return;
    }
    setPicked(next);
  }

  async function upload(files: File[]) {
    setPicked(null);
    setUploadProgress({ done: 0, total: files.length });
    const result: UploadResult = { documents: [], skipped: [] };
    try {
      for (const batch of uploadBatches(files)) {
        const { data } = await uploadDocuments(source.id, batch);
        result.documents.push(...(data?.documents ?? []));
        result.skipped.push(...(data?.skipped ?? []));
        setUploadProgress((current) => current && { ...current, done: current.done + batch.length });
      }
    } catch {
      // The request's own error toast says what went wrong; what went up before it stays.
    } finally {
      setUploadProgress(null);
    }
    if (result.documents.length > 0) {
      reportSuccess(
        `${plural(result.documents.length, "file")} added to '${source.name}'`,
        "They are being indexed; you can keep using the app.",
      );
    }
    if (result.skipped.length > 0) {
      reportWarning(
        `${plural(result.skipped.length, "file")} not added`,
        result.skipped.map((s) => `'${s.name}': ${s.reason}`).join(" "),
      );
    }
    onChanged();
  }

  async function moveTo(priority: KnowledgeSource["priority"]) {
    await updateSource(source.id, { priority }).catch(() => undefined);
    onChanged();
  }

  async function retry(document: KnowledgeDocument) {
    await retryDocument(document.id).catch(() => undefined);
    onChanged();
  }

  const carriesFiles = (event: React.DragEvent) => event.dataTransfer.types.includes("Files");

  return (
    <section
      aria-label={source.name}
      className="rounded-lg border border-border bg-card"
    >
      <header className="flex items-center gap-2 border-b border-border px-3 py-2">
        <h4 className="min-w-0 flex-1 truncate text-sm font-medium">{source.name}</h4>
        <span className="font-mono text-xs text-muted-foreground">
          {plural(source.documents.length, "file")}
        </span>
        <DropdownMenu>
          <DropdownMenuTrigger
            className="flex size-6 items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-1 focus-visible:ring-ring"
            title={`Options for ${source.name}`}
          >
            <EllipsisVertical className="size-3.5" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" side="bottom" sideOffset={4} className="w-52">
            <DropdownMenuItem onClick={() => setIsRenaming(true)}>
              <Pencil className="size-3.5" />
              Rename
            </DropdownMenuItem>
            {PRIORITIES.filter((p) => p !== source.priority).map((priority) => (
              <DropdownMenuItem key={priority} onClick={() => moveTo(priority)}>
                <ArrowRightLeft className="size-3.5" />
                Move to {PRIORITY_LABELS[priority].title.toLowerCase()}
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onClick={() => setIsDeleting(true)}>
              <Trash2 className="size-3.5" />
              Delete source
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </header>

      <div className="p-2">
        {source.documents.length > 0 && (
          <ul className="mb-2 flex flex-col">
            {source.documents.map((document) => (
              <DocumentRow
                key={document.id}
                document={document}
                onOpen={() => onOpenDocument(document)}
                onRetry={() => retry(document)}
                onDelete={() => setDocumentToDelete(document)}
              />
            ))}
          </ul>
        )}

        <div
          onDragOver={(event) => {
            if (!carriesFiles(event) || isUploading) return;
            event.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setIsDragging(false);
          }}
          onDrop={(event) => {
            if (!carriesFiles(event) || isUploading) return;
            event.preventDefault();
            setIsDragging(false);
            void pickFromDrop(event.dataTransfer).then(review);
          }}
          className={cn(
            "flex w-full flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-md border border-dashed border-border px-3 py-2.5 text-xs text-muted-foreground transition-colors",
            isDragging && "border-foreground bg-accent text-foreground",
          )}
        >
          {isUploading ? (
            <span className="flex items-center gap-2">
              <LogoLoader className="size-3.5" />
              Uploading {uploadProgress.done}/{uploadProgress.total}…
            </span>
          ) : isDragging ? (
            "Drop the files or folder to add them"
          ) : (
            <>
              <span>Drop files or a folder here, or</span>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className={pickButton}
              >
                <FileUp className="size-3.5" />
                Choose files
              </button>
              <button
                type="button"
                onClick={() => folderInputRef.current?.click()}
                className={pickButton}
              >
                <FolderUp className="size-3.5" />
                Choose a folder
              </button>
            </>
          )}
        </div>
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept={ACCEPTED_ATTACHMENT_TYPES}
          className="hidden"
          data-testid={`source-${source.id}-file-input`}
          onChange={(event) => {
            review(pickFromInput(event.target.files ?? []));
            event.target.value = "";
          }}
        />
        <input
          // React has no prop for it: the attribute turns the picker into a folder picker.
          ref={(input) => {
            folderInputRef.current = input;
            input?.setAttribute("webkitdirectory", "");
          }}
          type="file"
          multiple
          className="hidden"
          data-testid={`source-${source.id}-folder-input`}
          onChange={(event) => {
            review(pickFromInput(event.target.files ?? []));
            event.target.value = "";
          }}
        />
      </div>

      {picked && (
        <UploadReviewDialog
          picked={picked}
          sourceName={source.name}
          onConfirm={(files) => void upload(files)}
          onClose={() => setPicked(null)}
        />
      )}

      <RenameDialog
        open={isRenaming}
        onOpenChange={setIsRenaming}
        initialTitle={source.name}
        entityName="Source"
        onConfirm={async (name) => {
          await updateSource(source.id, { name });
          onChanged();
        }}
      />
      <DeleteConfirmationDialog
        open={isDeleting}
        onOpenChange={setIsDeleting}
        itemName={source.name}
        entityName="Source"
        warning={
          source.documents.length > 0
            ? `Its ${plural(source.documents.length, "file")} and their index are deleted too.`
            : undefined
        }
        onConfirm={async () => {
          await deleteSource(source.id);
          onChanged();
        }}
      />
      <DeleteConfirmationDialog
        open={documentToDelete !== null}
        onOpenChange={(open) => !open && setDocumentToDelete(null)}
        itemName={documentToDelete?.originalName}
        entityName="File"
        warning="The agent will no longer find what it says."
        onConfirm={async () => {
          if (!documentToDelete) return;
          await deleteDocument(documentToDelete.id);
          onChanged();
        }}
      />
    </section>
  );
}
