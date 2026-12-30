import { useState } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { FileKindIcon } from "@/features/chats/components/FileKindIcon";
import { formatSize } from "@/features/chats/lib/fileKind";
import type { PickedFiles } from "../lib/pickFiles";

interface UploadReviewDialogProps {
  picked: PickedFiles;
  sourceName: string;
  onConfirm: (files: File[]) => void;
  onClose: () => void;
}

interface Row {
  file: File;
  path: string;
  /** The name without its extension: the extension says how to read the file, so it stays. */
  stem: string;
  extension: string;
}

function splitName(path: string): { stem: string; extension: string } {
  const dot = path.lastIndexOf(".");
  return dot <= 0 ? { stem: path, extension: "" } : { stem: path.slice(0, dot), extension: path.slice(dot) };
}

/** Renamed only when the name changed; an emptied name keeps the original. */
function toUpload(row: Row): File {
  const name = `${row.stem.trim() || splitName(row.path).stem}${row.extension}`;
  return name === row.file.name
    ? row.file
    : new File([row.file], name, { type: row.file.type, lastModified: row.file.lastModified });
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

/**
 * The files about to be added, each named after its file (with its folder
 * path, if it came in a folder). Any name can be changed before uploading.
 * Mounted only while open, so each pick starts from the files' own names.
 */
export function UploadReviewDialog({ picked, sourceName, onConfirm, onClose }: UploadReviewDialogProps) {
  const [rows, setRows] = useState<Row[]>(() =>
    picked.files.map(({ file, path }) => ({ file, path, ...splitName(path) }))
  );

  const setStem = (index: number, stem: string) =>
    setRows((current) => current.map((row, i) => (i === index ? { ...row, stem } : row)));
  const remove = (index: number) => setRows((current) => current.filter((_, i) => i !== index));

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (rows.length === 0) return;
    onConfirm(rows.map(toUpload));
  }

  const { leftOut } = picked;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[85vh] flex-col sm:max-w-2xl">
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-col gap-4">
          <DialogHeader>
            <DialogTitle>Add files to '{sourceName}'</DialogTitle>
            <DialogDescription>
              Each file keeps its name unless you change it. The name is what the agent cites, so add whatever
              helps tell the files apart.
            </DialogDescription>
          </DialogHeader>

          {rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No files left to add. Close this and choose other files or a folder.
            </p>
          ) : (
            <ul className="-mx-1 flex min-h-0 flex-col gap-1 overflow-auto px-1" aria-label="Files to add">
              {rows.map((row, index) => (
                <li key={`${row.path}:${index}`} className="flex items-center gap-2">
                  <FileKindIcon attachment={{ originalName: row.file.name, mimeType: row.file.type }} className="size-8" />
                  <div className="flex min-w-0 flex-1 items-center gap-1">
                    <Input
                      value={row.stem}
                      onChange={(event) => setStem(index, event.target.value)}
                      aria-label={`Name for ${row.path}`}
                      className="h-8"
                    />
                    {row.extension && (
                      <span className="shrink-0 font-mono text-xs text-muted-foreground">{row.extension}</span>
                    )}
                  </div>
                  <span className="w-16 shrink-0 text-right font-mono text-xs text-muted-foreground">
                    {formatSize(row.file.size)}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    onClick={() => remove(index)}
                    title={`Don't add ${row.path}`}
                  >
                    <X />
                  </Button>
                </li>
              ))}
            </ul>
          )}

          {leftOut.length > 0 && (
            <p className="text-xs text-muted-foreground">
              Left out, since their type can't be read: {leftOut.slice(0, 5).join(", ")}
              {leftOut.length > 5 && ` and ${leftOut.length - 5} more`}.
            </p>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={rows.length === 0}>
              Add {plural(rows.length, "file")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
