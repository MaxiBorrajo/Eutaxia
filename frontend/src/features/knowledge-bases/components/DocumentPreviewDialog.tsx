import { Download } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { FileKindIcon } from "@/features/chats/components/FileKindIcon";
import { fileKind, formatSize, type FileKind } from "@/features/chats/lib/fileKind";
import { documentDownloadUrl, documentInlineUrl } from "../api/knowledgeBases";

// The webview shows these itself; Office files and CSV would download instead.
const INLINE_KINDS: FileKind[] = ["pdf", "text", "markdown", "json"];

/** Enough of a file to open it: a search hit only knows its id and name. */
export interface PreviewableDocument {
  id: number;
  originalName: string;
  mimeType?: string;
  sizeBytes?: number;
}

interface DocumentPreviewDialogProps {
  document: PreviewableDocument | null;
  onClose: () => void;
}

/** The original file, opened large. PDFs and images show here; anything else downloads. */
export function DocumentPreviewDialog({ document, onClose }: DocumentPreviewDialogProps) {
  const mimeType = document?.mimeType ?? "";
  const kind = document ? fileKind(document.originalName, mimeType) : "other";

  return (
    <Dialog open={document !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex h-[88vh] w-[94vw] max-w-5xl flex-col sm:max-w-5xl">
        {document && (
          <>
            <DialogHeader className="flex-row items-center gap-3 pr-8">
              <FileKindIcon attachment={{ originalName: document.originalName, mimeType }} />
              <div className="min-w-0 flex-1">
                <DialogTitle className="truncate">{document.originalName}</DialogTitle>
                {document.sizeBytes !== undefined && (
                  <DialogDescription className="text-xs">
                    {formatSize(document.sizeBytes)}
                  </DialogDescription>
                )}
              </div>
              <a
                href={documentDownloadUrl(document.id)}
                className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                title="Download"
              >
                <Download className="size-4" />
              </a>
            </DialogHeader>
            <div className="min-h-0 flex-1 overflow-auto text-sm">
              {kind === "image" ? (
                <img
                  src={documentDownloadUrl(document.id)}
                  alt={document.originalName}
                  className="mx-auto max-h-[70vh] w-auto object-contain"
                />
              ) : INLINE_KINDS.includes(kind) ? (
                <iframe
                  title={document.originalName}
                  src={documentInlineUrl(document.id)}
                  className="h-full w-full rounded-md border border-border bg-paper"
                />
              ) : (
                <div className="flex h-full flex-col items-center justify-center gap-3 text-muted-foreground">
                  <p>This type of file can't be shown here. Download it to open it with its app.</p>
                  <a
                    href={documentDownloadUrl(document.id)}
                    className="flex items-center gap-1.5 text-foreground underline underline-offset-4 hover:opacity-80"
                  >
                    <Download className="size-4" />
                    Download {document.originalName}
                  </a>
                </div>
              )}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
