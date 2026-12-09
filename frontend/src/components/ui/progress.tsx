import { cn } from "@/lib/utils";

interface ProgressProps {
  /** 0 to 100. */
  value: number;
  className?: string;
}

export function Progress({ value, className }: ProgressProps) {
  return (
    <div
      role="progressbar"
      aria-valuenow={Math.round(value)}
      aria-valuemin={0}
      aria-valuemax={100}
      className={cn("h-2 w-full overflow-hidden rounded-full bg-muted", className)}
    >
      <div className="h-full rounded-full bg-foreground transition-all duration-300 ease-out" style={{ width: `${value}%` }} />
    </div>
  );
}
