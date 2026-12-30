import { useState } from "react";
import { CircleAlert, Pencil, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LogoLoader } from "@/components/Logo";
import { useModels } from "@/features/models/ModelsContext";
import { useKnowledgeBases } from "../KnowledgeBasesContext";
import { useKnowledgeBase } from "../hooks/useKnowledgeBase";
import { PRIORITIES } from "../types";
import { DocumentPreviewDialog, type PreviewableDocument } from "./DocumentPreviewDialog";
import { EditKnowledgeBaseDialog } from "./EditKnowledgeBaseDialog";
import { PrioritySection } from "./PrioritySection";
import { ReindexDialog } from "./ReindexDialog";
import { SearchPreview } from "./SearchPreview";

interface KnowledgeBaseDetailProps {
  id: string;
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

export function KnowledgeBaseDetail({ id }: KnowledgeBaseDetailProps) {
  const { base, notFound, reload } = useKnowledgeBase(id);
  const { updateKnowledgeBase, refreshKnowledgeBases } = useKnowledgeBases();
  const { embeddingModelStatus } = useModels();
  const [isEditing, setIsEditing] = useState(false);
  const [isReindexing, setIsReindexing] = useState(false);
  const [preview, setPreview] = useState<PreviewableDocument | null>(null);

  // Sources and files change the counts the sidebar sorts by.
  const handleChanged = () => {
    void reload();
    refreshKnowledgeBases();
  };

  if (notFound) {
    return (
      <div className="flex flex-1 items-center justify-center p-6 text-sm text-muted-foreground">
        This knowledge base no longer exists. Pick another one from the list or create a new one.
      </div>
    );
  }
  if (!base) {
    return (
      <div className="flex flex-1 items-center justify-center gap-2 text-sm text-muted-foreground">
        <LogoLoader />
        Loading the knowledge base…
      </div>
    );
  }

  const documents = base.sources.flatMap((s) => s.documents);
  const indexingCount = documents.filter((d) => d.status === "pending").length;
  const embeddingMissing =
    embeddingModelStatus && !embeddingModelStatus.available && embeddingModelStatus.model === base.embeddingModel;

  return (
    <div className="flex-1 overflow-auto">
      <div className="mx-auto flex max-w-3xl flex-col gap-5 p-6">
        <header className="flex flex-col gap-1.5">
          <div className="flex items-start gap-2">
            <h1 className="text-display min-w-0 flex-1 text-lg wrap-break-word">{base.name}</h1>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => setIsReindexing(true)}
              disabled={documents.length === 0 || indexingCount > 0}
              title={
                indexingCount > 0
                  ? "Wait for the files being indexed to finish"
                  : "Index every file again from its original"
              }
            >
              <RotateCw />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => setIsEditing(true)}
              title="Edit name and description"
            >
              <Pencil />
            </Button>
          </div>
          {base.description && (
            <p className="text-sm whitespace-pre-wrap text-muted-foreground">{base.description}</p>
          )}
          <p className="flex flex-wrap items-center gap-x-2 font-mono text-xs text-muted-foreground">
            <span>{base.embeddingModel}</span>
            <span>·</span>
            <span>{plural(base.sources.length, "source")}</span>
            <span>·</span>
            <span>{plural(documents.length, "file")}</span>
            {indexingCount > 0 && (
              <span className="flex items-center gap-1.5 text-foreground">
                · <LogoLoader size={12} /> indexing {plural(indexingCount, "file")}
              </span>
            )}
          </p>
        </header>

        {embeddingMissing && (
          <p className="flex items-start gap-2 rounded-lg border border-warning bg-warning-muted p-3 text-sm text-warning">
            <CircleAlert className="mt-0.5 size-4 shrink-0" />
            <span>
              Files can't be indexed or searched until <span className="font-mono">{base.embeddingModel}</span> is
              installed in Ollama. Run <span className="font-mono">ollama pull {base.embeddingModel}</span>, then
              retry the files that failed.
            </span>
          </p>
        )}

        <p className="text-xs text-muted-foreground">
          To use it in a chat, turn on <span className="font-mono">knowledge_search</span> in Plugins and choose
          this base in its settings.
        </p>

        <Tabs defaultValue="sources">
          <TabsList>
            <TabsTrigger value="sources">Sources</TabsTrigger>
            <TabsTrigger value="search">Try a search</TabsTrigger>
          </TabsList>
          <TabsContent value="sources" className="flex flex-col gap-6 pt-3">
            {PRIORITIES.map((priority) => (
              <PrioritySection
                key={priority}
                kbId={base.id}
                priority={priority}
                sources={base.sources.filter((s) => s.priority === priority)}
                onChanged={handleChanged}
                onOpenDocument={setPreview}
              />
            ))}
          </TabsContent>
          <TabsContent value="search" className="pt-3">
            <SearchPreview
              kbId={base.id}
              onOpenDocument={(hit) => {
                const document = documents.find((d) => d.id === hit.documentId);
                setPreview(document ?? { id: hit.documentId, originalName: hit.documentName });
              }}
            />
          </TabsContent>
        </Tabs>
      </div>

      {isEditing && (
        <EditKnowledgeBaseDialog
          open
          onOpenChange={setIsEditing}
          initialValues={{ name: base.name, description: base.description }}
          onSave={async (values) => {
            await updateKnowledgeBase(id, values);
            await reload();
          }}
        />
      )}
      <ReindexDialog
        kbId={base.id}
        fileCount={documents.length}
        open={isReindexing}
        onOpenChange={setIsReindexing}
        onReindexed={handleChanged}
      />
      <DocumentPreviewDialog document={preview} onClose={() => setPreview(null)} />
    </div>
  );
}
