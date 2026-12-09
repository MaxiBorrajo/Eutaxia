import { useState, useEffect, useRef } from "react";
import { Handle, Position } from "@xyflow/react";
import { DEFAULT_DIRECTION, handlePositions, isVertical } from "./layoutDirection";
import type { LayoutDirection } from "./layoutDirection";
import { AlertCircle, GitFork } from "lucide-react";

export interface ConditionNodeData {
  name: string;
  config?: {
    condition?: {
      field: string;
      operator: string;
      value: unknown;
    };
    [key: string]: unknown;
  };
  isActive?: boolean;
  isUpdating?: boolean;
  isExecuting?: boolean;
  isSelected?: boolean;
  hasError?: boolean;
  direction?: LayoutDirection;
}

function formatRule(condition?: {
  field: string;
  operator: string;
  value: unknown;
}): string {
  if (!condition || !condition.field) return "";
  const opMap: Record<string, string> = {
    equals: "==",
    not_equals: "!=",
    greater_than: ">",
    greater_than_or_equals: ">=",
    less_than: "<",
    less_than_or_equals: "<=",
    contains: "contains",
    not_contains: "!contains",
    starts_with: "starts with",
    ends_with: "ends with",
    is_empty: "is empty",
    is_not_empty: "not empty",
    in: "in",
    not_in: "!in",
    regex_match: "matches",
  };
  const op = opMap[condition.operator] || condition.operator;
  if (condition.operator === "is_empty" || condition.operator === "is_not_empty") {
    return `${condition.field} ${op}`;
  }
  const val =
    typeof condition.value === "string"
      ? `"${condition.value}"`
      : JSON.stringify(condition.value);
  return `${condition.field} ${op} ${val ?? ""}`;
}

export function ConditionNode({
  id,
  data,
  selected,
}: {
  id: string;
  data: ConditionNodeData;
  selected?: boolean;
}) {
  const isSelected = selected || data.isSelected;
  const forward = handlePositions(data.direction).source;
  const vertical = isVertical(data.direction ?? DEFAULT_DIRECTION);
  const isUpdating = data.isUpdating;
  const isExecuting = data.isExecuting;

  let borderColor = "var(--border)";
  let filter = "drop-shadow(0 8px 24px var(--shadow-color))";

  if (isUpdating) {
    borderColor = "var(--warning)";
    filter = "drop-shadow(0 0 24px color-mix(in srgb, var(--warning) 45%, transparent))";
  } else if (isExecuting) {
    borderColor = "var(--brand)";
    filter = "drop-shadow(0 0 28px color-mix(in srgb, var(--brand) 55%, transparent))";
  } else if (data.hasError) {
    borderColor = "var(--destructive)";
    filter = "drop-shadow(0 0 20px color-mix(in srgb, var(--destructive) 45%, transparent))";
  } else if (isSelected) {
    borderColor = "var(--brand)";
    filter = "drop-shadow(0 0 16px color-mix(in srgb, var(--brand) 40%, transparent))";
  }

  const rule = formatRule(data.config?.condition);
  const containerRef = useRef<HTMLDivElement>(null);
  const [nodeHeight, setNodeHeight] = useState(136);

  useEffect(() => {
    if (!containerRef.current) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const measured = Math.ceil(entry.borderBoxSize?.[0]?.blockSize ?? entry.contentRect.height);
        if (measured > 0 && Math.abs(measured - nodeHeight) > 1) {
          setNodeHeight(measured);
        }
      }
    });
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, [nodeHeight, rule, data.name]);

  return (
    <div
      ref={containerRef}
      className="relative w-[260px] min-h-[136px] overflow-hidden cursor-pointer select-none text-left"
      style={{ filter }}
    >

      <Handle
        type="target"
        position={handlePositions(data.direction).target}
        id="target"
        className="!w-3 !h-3 !bg-muted-foreground hover:!bg-primary !border-2 !border-card transition-colors shadow-sm z-20"
      />

      <svg
        className="absolute inset-0 w-full h-full pointer-events-none"
        viewBox={`0 0 260 ${nodeHeight}`}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d={`M 14 1 L 246 1 L 259 14 L 259 ${nodeHeight - 14} L 246 ${nodeHeight - 1} L 14 ${nodeHeight - 1} L 1 ${nodeHeight - 14} L 1 14 Z`}
          fill="var(--card)"
          stroke={borderColor}
          strokeWidth="1"
          className="transition-colors duration-200"
        />
        <path
          d="M 14 1 L 246 1 L 259 14 L 259 28 L 1 28 L 1 14 Z"
          fill="color-mix(in srgb, var(--chart-3) 12%, transparent)"
        />
        <line
          x1="1"
          y1="28"
          x2="259"
          y2="28"
          stroke="color-mix(in srgb, var(--chart-3) 35%, transparent)"
          strokeWidth="1"
        />
      </svg>
      <div className="relative z-10 px-3.5 py-1.5 h-7 flex items-center justify-between text-chart-3 pointer-events-none">
        <div className="flex items-center gap-1.5">
          <GitFork className="size-3.5 shrink-0 text-chart-3" />
          <span className="text-[10px] font-mono font-semibold tracking-wider uppercase text-chart-3">
            CONDITION ROUTER
          </span>
        </div>

        {isExecuting ? (
          <div className="flex items-center gap-1 text-brand">
            <span className="size-1.5 rounded-full bg-brand animate-ping" />
            <span className="text-[8px] font-bold">RUNNING</span>
          </div>
        ) : isUpdating ? (
          <div className="flex items-center gap-1 text-warning">
            <span className="size-1.5 rounded-full bg-warning animate-ping" />
            <span className="text-[8px] font-bold">EDITING</span>
          </div>
        ) : data.hasError ? (
          <div className="flex items-center gap-1 text-destructive">
            <AlertCircle className="size-3" />
            <span className="text-[8px] font-bold">ERROR</span>
          </div>
        ) : (
          <span className="text-[9px] text-chart-3 font-mono">LOGIC</span>
        )}
      </div>
      <div className="relative z-10 px-3.5 pt-2.5 pb-4.5 flex flex-col pointer-events-none">
        <div className="text-left">
          <h4
            className="font-semibold text-xs text-foreground tracking-tight leading-snug wrap-break-word"
            title={data.name}
          >
            {data.name || "Condition"}
          </h4>
          <span className="text-[10px] text-muted-foreground font-mono">
            ID: {id || "condition"}
          </span>
        </div>
        {rule ? (
          <div
            className="px-2.5 py-1 rounded-md bg-muted/90 border border-chart-3/30 text-[10.5px] text-chart-3 font-mono leading-tight shadow-sm text-left mt-2 break-all"
            title={rule}
          >
            {rule}
          </div>
        ) : (
          <div className="text-[10px] text-muted-foreground font-mono text-left mt-2">
            evaluating condition...
          </div>
        )}
      </div>
      <Handle
        type="source"
        position={forward}
        style={vertical ? { left: "30%" } : undefined}
        id="true"
        className="w-3! h-3! bg-success! hover:bg-success/80! border-2! border-card! transition-colors shadow-sm z-20"
      />
      <Handle
        type="source"
        position={vertical ? forward : Position.Bottom}
        style={vertical ? { left: "70%" } : undefined}
        id="false"
        className="w-3! h-3! bg-destructive! hover:bg-destructive/80! border-2! border-card! transition-colors shadow-sm z-20"
      />
    </div>
  );
}

