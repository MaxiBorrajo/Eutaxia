import { BookOpen, MessageSquare, Workflow, type LucideIcon } from "lucide-react";

export type AppView = "chat" | "executions" | "knowledge";

const VIEWS: { view: AppView; title: string; icon: LucideIcon }[] = [
  { view: "chat", title: "Chats", icon: MessageSquare },
  { view: "executions", title: "Executions", icon: Workflow },
  { view: "knowledge", title: "Knowledge bases", icon: BookOpen },
];

interface ViewSwitcherProps {
  currentView: AppView;
  onViewChange: (view: AppView) => void;
}

export function ViewSwitcher({ currentView, onViewChange }: ViewSwitcherProps) {
  return (
    <div className="flex items-center rounded-lg bg-card border p-0.5">
      {VIEWS.map(({ view, title, icon: Icon }) => (
        <button
          key={view}
          type="button"
          onClick={() => onViewChange(view)}
          className={`flex items-center justify-center p-1.5 rounded-md transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring ${
            currentView === view
              ? "bg-muted text-foreground"
              : "text-muted-foreground hover:bg-muted/50 hover:text-foreground"
          }`}
          title={title}
        >
          <Icon className="size-2.5" />
        </button>
      ))}
    </div>
  );
}
