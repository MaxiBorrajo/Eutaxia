import type { ReactNode } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Code2,
  ExternalLink,
  FileCode,
  FileText,
  Image as ImageIcon,
  Table as TableIcon,
  Terminal,
} from "lucide-react";
import type { ExecutionResultType } from "@/features/executions/types";

interface ResultTheme {
  label: string;
  badgeBg: string;
  icon: ReactNode;
}

function theme(label: string, color: string, Icon: typeof FileText): ResultTheme {
  const textClasses = color
    .split(" ")
    .filter((cls) => cls.includes("text-"))
    .join(" ");
  return {
    label,
    badgeBg: color,
    icon: <Icon className={`size-3.5 ${textClasses}`} />,
  };
}

const RESULT_THEMES: Record<string, ResultTheme> = {
  file: theme("FILE DELIVERABLE", "text-chart-2 bg-chart-2/10 border-chart-2/20", FileText),
  markdown: theme("MARKDOWN REPORT", "text-chart-2 bg-chart-2/10 border-chart-2/20", FileText),
  table: theme("TABULAR DATA", "text-chart-1 bg-chart-1/10 border-chart-1/20", TableIcon),
  json: theme("STRUCTURED JSON", "text-chart-1 bg-chart-1/10 border-chart-1/20", Code2),
  terminal: theme("SHELL OUTPUT", "text-chart-4 bg-chart-4/10 border-chart-4/20", Terminal),
  boolean: theme("DECISION RESULT", "text-chart-3 bg-chart-3/10 border-chart-3/20", CheckCircle2),
  image: theme("GENERATED IMAGE", "text-chart-4 bg-chart-4/10 border-chart-4/20", ImageIcon),
  url: theme("DESTINATION URL", "text-chart-2 bg-chart-2/10 border-chart-2/20", ExternalLink),
  error: theme("EXECUTION ERROR", "text-destructive bg-destructive-muted border-destructive/20", AlertTriangle),
};

const DEFAULT_THEME = theme("OUTPUT", "bg-muted text-muted-foreground border-border", FileCode);

export function getResultTheme(type: ExecutionResultType): ResultTheme {
  return RESULT_THEMES[type] ?? DEFAULT_THEME;
}
