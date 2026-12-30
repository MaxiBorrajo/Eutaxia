import { useState } from "react";
import { BookOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createKnowledgeBase } from "../api/knowledgeBases";
import { KnowledgeBaseFields, type KnowledgeBaseFieldValues } from "./KnowledgeBaseFields";

interface CreateKnowledgeBaseProps {
  onCreated: (id: string) => void;
}

/** What the view shows with no base selected: the way to make one. */
export function CreateKnowledgeBase({ onCreated }: CreateKnowledgeBaseProps) {
  const [values, setValues] = useState<KnowledgeBaseFieldValues>({ name: "", description: "" });
  const [isSaving, setIsSaving] = useState(false);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!values.name.trim() || isSaving) return;
    setIsSaving(true);
    try {
      const { data } = await createKnowledgeBase({
        name: values.name.trim(),
        description: values.description.trim(),
      });
      if (data) onCreated(String(data.id));
    } catch {
      // The request's own error toast says what went wrong.
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="flex flex-1 items-center justify-center overflow-auto p-6">
      <form onSubmit={handleSubmit} className="flex w-full max-w-md flex-col gap-5">
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-2">
            <BookOpen className="size-5" />
            <h1 className="text-display text-lg">Create a knowledge base</h1>
          </div>
          <p className="text-sm text-muted-foreground">
            Put together the material of one subject so the agent answers from it. Next you add sources,
            such as the slides or the textbook, and say which one to trust first.
          </p>
        </div>
        <KnowledgeBaseFields values={values} onChange={setValues} disabled={isSaving} autoFocus />
        <Button type="submit" className="self-end" disabled={!values.name.trim() || isSaving}>
          {isSaving ? "Creating…" : "Create knowledge base"}
        </Button>
      </form>
    </div>
  );
}
