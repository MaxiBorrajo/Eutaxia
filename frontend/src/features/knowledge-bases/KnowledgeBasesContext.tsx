import { createContext, useContext, type ReactNode } from "react";
import {
  deleteKnowledgeBase,
  listKnowledgeBases,
  updateKnowledgeBase as updateKnowledgeBaseRequest,
} from "@/features/knowledge-bases/api/knowledgeBases";
import { useEntityListState } from "@/hooks/useEntityListState";
import type { KnowledgeBaseSummary } from "@/features/knowledge-bases/types";

interface KnowledgeBaseUpdate {
  name?: string;
  description?: string;
}

interface KnowledgeBasesContextValue {
  knowledgeBases: KnowledgeBaseSummary[];
  /** null shows the form that creates a base. */
  activeKnowledgeBaseId: string | null;
  isLoadingKnowledgeBases: boolean;
  refreshKnowledgeBases: () => void;
  selectKnowledgeBase: (id: string) => void;
  startNewKnowledgeBase: () => void;
  deleteKnowledgeBase: (id: string) => Promise<void>;
  updateKnowledgeBase: (id: string, update: KnowledgeBaseUpdate) => Promise<void>;
  renameKnowledgeBase: (id: string, name: string) => Promise<void>;
  onKnowledgeBaseCreated: (id: string) => void;
}

const KnowledgeBasesContext = createContext<KnowledgeBasesContextValue | null>(null);

export function KnowledgeBasesProvider({ children }: { children: ReactNode }) {
  const state = useEntityListState<KnowledgeBaseSummary, KnowledgeBaseUpdate>(
    {
      list: listKnowledgeBases,
      remove: deleteKnowledgeBase,
      update: async (id, update) => {
        const { data } = await updateKnowledgeBaseRequest(id, update);
        return {
          data: data
            ? { name: data.name, description: data.description, updatedAt: data.updatedAt }
            : undefined,
        };
      },
    },
    (base, update, serverBase) => ({
      ...base,
      ...update,
      ...serverBase,
      updatedAt: serverBase?.updatedAt ?? Date.now(),
    }),
  );

  const value: KnowledgeBasesContextValue = {
    knowledgeBases: state.items,
    activeKnowledgeBaseId: state.activeId,
    isLoadingKnowledgeBases: state.isLoading,
    refreshKnowledgeBases: state.refresh,
    selectKnowledgeBase: state.select,
    startNewKnowledgeBase: state.startNew,
    deleteKnowledgeBase: state.remove,
    updateKnowledgeBase: state.update,
    renameKnowledgeBase: (id, name) => state.update(id, { name }),
    onKnowledgeBaseCreated: state.onCreated,
  };

  return (
    <KnowledgeBasesContext.Provider value={value}>
      {children}
    </KnowledgeBasesContext.Provider>
  );
}

export function useKnowledgeBases(): KnowledgeBasesContextValue {
  const context = useContext(KnowledgeBasesContext);
  if (!context) {
    throw new Error("useKnowledgeBases must be used within a KnowledgeBasesProvider");
  }
  return context;
}
