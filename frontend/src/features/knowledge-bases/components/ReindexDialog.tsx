import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { reindexKnowledgeBase } from "../api/knowledgeBases";

interface ReindexDialogProps {
  kbId: number;
  fileCount: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onReindexed: () => void;
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

export function ReindexDialog({ kbId, fileCount, open, onOpenChange, onReindexed }: ReindexDialogProps) {
  const [isStarting, setIsStarting] = useState(false);

  async function handleConfirm() {
    setIsStarting(true);
    try {
      await reindexKnowledgeBase(kbId);
      onOpenChange(false);
      onReindexed();
    } catch {
      // The request's own error toast says what went wrong.
    } finally {
      setIsStarting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Index all {plural(fileCount, "file")} again</DialogTitle>
          <DialogDescription>
            Each file is read again from its original, so files added before an improvement to how text is read
            get it too. Until a file is done, searches don't find it. Scanned pages go through OCR again.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isStarting}>
            Cancel
          </Button>
          <Button onClick={handleConfirm} disabled={isStarting}>
            {isStarting ? "Starting…" : "Index again"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
