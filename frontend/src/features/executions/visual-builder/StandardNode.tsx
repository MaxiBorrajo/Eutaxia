import { useState } from "react";
import { Handle } from "@xyflow/react";
import { handlePositions } from "./layoutDirection";
import type { LayoutDirection } from "./layoutDirection";
import {
  AlertCircle,
  Bot,
  Brain,
  Globe,
  FileText,
  FileCode,
  Terminal,
  Clock,
  Wrench,
  PlayCircle,
  Flag,
  Sparkles,
  Puzzle,
  Cpu,
  ChevronDown,
  ChevronRight,
} from "lucide-react";
import type { NodeType } from "@/features/executions/types";

export interface StandardNodeData {
  name: string;
  type: NodeType;
  config?: Record<string, any>;
  isActive?: boolean;
  isUpdating?: boolean;
  isExecuting?: boolean;
  isSelected?: boolean;
  hasError?: boolean;
  activeTool?: string | null;
  direction?: LayoutDirection;
}

function getToolIcon(toolName: string) {
  const lower = toolName.toLowerCase();
  if (lower.includes("search") && lower.includes("web")) {
    return <Globe className="size-3.5 text-chart-1 shrink-0" />;
  }
  if (lower.includes("read") && lower.includes("web")) {
    return <FileText className="size-3.5 text-chart-2 shrink-0" />;
  }
  if (lower.includes("file") || lower.includes("folder")) {
    return <FileCode className="size-3.5 text-chart-3 shrink-0" />;
  }
  if (lower.includes("shell") || lower.includes("bash") || lower.includes("terminal")) {
    return <Terminal className="size-3.5 text-chart-4 shrink-0" />;
  }
  if (lower.includes("time") || lower.includes("date") || lower.includes("clock")) {
    return <Clock className="size-3.5 text-chart-3 shrink-0" />;
  }
  return <Wrench className="size-3.5 text-muted-foreground shrink-0" />;
}

export function StandardNode({
  id,
  data,
  selected,
}: {
  id: string;
  data: StandardNodeData;
  selected?: boolean;
}) {
  const [isExpanded, setIsExpanded] = useState(false);
  const isSelected = selected || data.isSelected;
  const isUpdating = data.isUpdating;
  const isExecuting = data.isExecuting;
  const plugins: string[] = Array.isArray(data.config?.plugins)
    ? data.config.plugins
    : [];
  const hasTools = data.type === "llm" && plugins.length > 0;
  const showTools = isExpanded || isExecuting || isSelected;

  let borderColor = "border-border";
  let boxShadow = "0 8px 24px -4px var(--shadow-color)";

  if (isUpdating) {
    borderColor = "border-warning";
    boxShadow = "0 0 24px color-mix(in srgb, var(--warning) 40%, transparent)";
  } else if (isExecuting) {
    borderColor = "border-brand";
    boxShadow = "0 0 28px color-mix(in srgb, var(--brand) 55%, transparent)";
  } else if (data.hasError) {
    borderColor = "border-destructive";
    boxShadow = "0 0 20px color-mix(in srgb, var(--destructive) 45%, transparent)";
  } else if (isSelected) {
    borderColor = "border-brand";
    boxShadow = "0 0 16px color-mix(in srgb, var(--brand) 40%, transparent)";
  }

  const getHeaderTheme = () => {
    switch (data.type) {
      case "start":
        return {
          bg: "bg-chart-2/10 border-b border-chart-2/20 text-chart-2",
          icon: <PlayCircle className="size-3.5" />,
          label: "START NODE",
        };
      case "end":
        return {
          bg: "bg-chart-5/10 border-b border-chart-5/20 text-chart-5",
          icon: <Flag className="size-3.5" />,
          label: "END NODE",
        };
      case "plugin":
        return {
          bg: "bg-chart-1/10 border-b border-chart-1/20 text-chart-1",
          icon: <Puzzle className="size-3.5" />,
          label: `PLUGIN: ${String(data.config?.pluginId || "TOOL").toUpperCase()}`,
        };
      case "llm":
        return hasTools
          ? {
              bg: "bg-chart-3/15 border-b border-chart-3/25 text-chart-3",
              icon: <Bot className="size-3.5" />,
              label: "AUTONOMOUS AGENT",
            }
          : {
              bg: "bg-chart-4/10 border-b border-chart-4/20 text-chart-4",
              icon: <Brain className="size-3.5" />,
              label: "LLM REASONER",
            };
      default:
        return {
          bg: "bg-muted/40 border-b border-border/50 text-muted-foreground",
          icon: <Sparkles className="size-3.5" />,
          label: "PROCESS",
        };
    }
  };

  const headerTheme = getHeaderTheme();

  return (
    <div
      className={`relative min-w-60 max-w-70 rounded-xl overflow-hidden border ${borderColor} bg-card/95 transition-all duration-200 text-left select-none`}
      style={{ boxShadow }}
    >
      {data.type !== "start" && (
        <Handle
          type="target"
          position={handlePositions(data.direction).target}
          className="w-3! h-3! bg-muted-foreground! hover:bg-primary! border-2! border-card! transition-colors shadow-sm"
        />
      )}
      <div
        className={`px-3 py-1.5 flex items-center justify-between text-[10px] font-mono tracking-wider font-semibold ${headerTheme.bg}`}
      >
        <div className="flex items-center gap-1.5">
          {headerTheme.icon}
          <span>{headerTheme.label}</span>
        </div>
        {isExecuting ? (
          <div className="flex items-center gap-1 text-brand">
            <span className="size-1.5 rounded-full bg-brand animate-ping" />
            <span className="text-[9px] font-bold">RUNNING</span>
          </div>
        ) : isUpdating ? (
          <div className="flex items-center gap-1 text-warning">
            <span className="size-1.5 rounded-full bg-warning animate-ping" />
            <span className="text-[9px] font-bold">EDITING</span>
          </div>
        ) : data.hasError ? (
          <div className="flex items-center gap-1 text-destructive">
            <AlertCircle className="size-3" />
            <span className="text-[9px] font-bold">ERROR</span>
          </div>
        ) : data.config?.model ? (
          <span className="text-[9px] text-foreground opacity-90 truncate max-w-22.5">
            {String(data.config.model)}
          </span>
        ) : null}
      </div>
      <div className="p-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h4 className="font-semibold text-xs text-foreground tracking-tight leading-snug">
              {data.name}
            </h4>
            <span className="text-[10px] text-muted-foreground font-mono">
              ID: {id}
            </span>
          </div>
          {data.config?.model && hasTools && (
            <div className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-muted border border-border/50 text-[9px] font-mono text-muted-foreground">
              <Cpu className="size-2.5 text-muted-foreground" />
              <span>{String(data.config.model)}</span>
            </div>
          )}
        </div>
        {hasTools && (
          <div className="mt-2.5">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setIsExpanded((prev) => !prev);
              }}
              className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-muted/80 border border-border/90 hover:border-muted-foreground/40 hover:bg-muted transition-all text-xs font-mono group cursor-pointer"
            >
              <div className="flex items-center gap-2">
                <span className="flex items-center -space-x-1.5">
                  {plugins.slice(0, 3).map((p) => (
                    <span
                      key={p}
                      className="size-5 rounded-full bg-card border border-border/80 flex items-center justify-center shadow-xs"
                      title={p}
                    >
                      {getToolIcon(p)}
                    </span>
                  ))}
                </span>
                <span className="text-[10.5px] font-medium text-muted-foreground">
                  {plugins.length} Attached Tools
                </span>
              </div>

              <div className="text-muted-foreground group-hover:text-foreground transition-colors">
                {showTools ? (
                  <ChevronDown className="size-3.5" />
                ) : (
                  <ChevronRight className="size-3.5" />
                )}
              </div>
            </button>
            {showTools && (
              <div className="mt-2 space-y-1.5 pt-2 border-t border-border/80">
                <div className="text-[10px] font-mono font-semibold text-muted-foreground uppercase tracking-wider mb-1.5 px-0.5">
                  Tools
                </div>

                {plugins.map((plugin) => {
                  const isToolActive = data.activeTool === plugin && isExecuting;

                  return (
                    <div
                      key={plugin}
                      className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg border text-xs font-mono transition-all duration-200 ${
                        isToolActive
                          ? "bg-brand-muted border-brand text-brand shadow-[0_0_12px_color-mix(in_srgb,var(--brand)_40%,transparent)] ring-1 ring-brand/40"
                          : "bg-muted/60 border-border/80 text-muted-foreground hover:border-muted-foreground/40 hover:bg-muted/90"
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {getToolIcon(plugin)}
                        <span className="truncate text-[11px] font-medium text-foreground">
                          {plugin}
                        </span>
                      </div>

                      {isToolActive && (
                        <div className="flex items-center gap-1 shrink-0 bg-brand-muted px-1.5 py-0.5 rounded text-[9px] font-bold text-brand">
                          <span className="size-1.5 rounded-full bg-brand animate-ping" />
                          RUNNING
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
      {data.type !== "end" && (
        <Handle
          type="source"
          position={handlePositions(data.direction).source}
          className="w-3! h-3! bg-muted-foreground! hover:bg-primary! border-2! border-card! transition-colors shadow-sm"
        />
      )}
    </div>
  );
}
