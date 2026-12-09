import type { SVGProps } from "react";
import { cn } from "@/lib/utils";

// 8x8 blocks on a 64x64 grid: [x, y].
const BLOCKS = [
  [32, 0], [16, 8], [32, 8], [48, 16],
  [8, 40], [24, 48], [40, 48], [24, 56],
];
const ACCENT_BLOCKS = [[0, 24], [8, 24], [48, 32], [56, 32]];

interface LogoMarkProps extends SVGProps<SVGSVGElement> {
  size?: number;
  animated?: boolean;
}

/** The mark alone. `animated` alternates it with its mirror image. */
function LogoMark({ size, animated, className, ...props }: LogoMarkProps) {
  return (
    <svg
      aria-hidden={props["aria-label"] ? undefined : true}
      {...props}
      width={size}
      height={size}
      viewBox="0 0 64 64"
      shapeRendering="crispEdges"
      className={cn("shrink-0", className)}
    >
      <g className={animated ? "logo-flip" : undefined}>
        {BLOCKS.map(([x, y]) => (
          <rect key={`${x}-${y}`} x={x} y={y} width={8} height={8} fill="currentColor" />
        ))}
        {ACCENT_BLOCKS.map(([x, y]) => (
          <rect key={`${x}-${y}`} x={x} y={y} width={8} height={8} className="fill-brand [.bg-brand_&]:fill-current" />
        ))}
      </g>
    </svg>
  );
}

/** Loading indicator: the animated mark, sized like an icon. */
export function LogoLoader({ size = 16, className, ...props }: LogoMarkProps) {
  // Inside a button it takes the button's text colour.
  return (
    <LogoMark
      size={size}
      animated
      className={cn("text-brand [button_&]:text-current", className)}
      {...props}
    />
  );
}

interface LogoProps {
  size?: number;
  withWordmark?: boolean;
  animated?: boolean;
  className?: string;
}

export function Logo({
  size = 32,
  withWordmark = false,
  animated = false,
  className,
}: LogoProps) {
  return (
    <div className={`flex items-center gap-2.5 ${className ?? ""}`}>
      <LogoMark
        size={size}
        animated={animated}
        role="img"
        aria-label="Eutaxia Logo"
        className="text-foreground"
      />
      {withWordmark && (
        <span className="text-display text-lg" style={{ fontStretch: "118%" }}>
          Eutaxia
        </span>
      )}
    </div>
  );
}
