import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export interface SegmentedTab<T extends string> {
  id: T;
  label: string;
  icon: ReactNode;
  badge?: number;
}

interface SegmentedTabsProps<T extends string> {
  tabs: SegmentedTab<T>[];
  active: T;
  onChange: (id: T) => void;
}

export function SegmentedTabs<T extends string>({
  tabs,
  active,
  onChange,
}: SegmentedTabsProps<T>) {
  return (
    <div className="inline-flex border-b border-border text-xs">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          aria-selected={active === tab.id}
          onClick={() => onChange(tab.id)}
          className={cn(
            "tab-underline flex items-center gap-1.5 px-3 py-1 font-medium transition-all cursor-pointer",
            active === tab.id
              ? "text-foreground"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {tab.icon}
          <span>{tab.label}</span>
          {tab.badge !== undefined && (
            <span className="text-[10px] font-mono px-1 rounded bg-muted text-muted-foreground">
              {tab.badge}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}
