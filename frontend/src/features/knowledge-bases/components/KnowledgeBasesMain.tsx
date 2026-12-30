import { useKnowledgeBases } from "../KnowledgeBasesContext";
import { CreateKnowledgeBase } from "./CreateKnowledgeBase";
import { KnowledgeBaseDetail } from "./KnowledgeBaseDetail";

/** The selected base, or the form that creates one when none is selected. */
export function KnowledgeBasesMain() {
  const { activeKnowledgeBaseId, onKnowledgeBaseCreated } = useKnowledgeBases();

  return activeKnowledgeBaseId ? (
    <KnowledgeBaseDetail key={activeKnowledgeBaseId} id={activeKnowledgeBaseId} />
  ) : (
    <CreateKnowledgeBase onCreated={onKnowledgeBaseCreated} />
  );
}
