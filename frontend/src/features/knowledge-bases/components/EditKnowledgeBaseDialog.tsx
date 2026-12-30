import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { KnowledgeBaseFields, type KnowledgeBaseFieldValues } from "./KnowledgeBaseFields";

interface EditKnowledgeBaseDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialValues: KnowledgeBaseFieldValues;
  onSave: (values: KnowledgeBaseFieldValues) => Promise<void>;
}

/** Mounted only while open, so each opening starts from the base's current values. */
export function EditKnowledgeBaseDialog({
  open,
  onOpenChange,
  initialValues,
  onSave,
}: EditKnowledgeBaseDialogProps) {
  const [values, setValues] = useState(initialValues);
  const [isSaving, setIsSaving] = useState(false);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!values.name.trim() || isSaving) return;
    setIsSaving(true);
    try {
      await onSave({ name: values.name.trim(), description: values.description.trim() });
      onOpenChange(false);
    } catch {
      // The request's own error toast says what went wrong.
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>Edit knowledge base</DialogTitle>
          </DialogHeader>
          <KnowledgeBaseFields values={values} onChange={setValues} disabled={isSaving} autoFocus />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isSaving}>
              Cancel
            </Button>
            <Button type="submit" disabled={!values.name.trim() || isSaving}>
              {isSaving ? "Saving…" : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
