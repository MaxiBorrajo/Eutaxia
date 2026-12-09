// Temporary tool to compare accent colours. Once one is chosen, move it to
// index.css and delete this file and its use in App.tsx.
import { useEffect, useState } from "react";
import { useTheme } from "next-themes";

const STORAGE_KEY = "eutaxia.accentPreview";
const PROPERTIES = ["--primary", "--ring", "--primary-foreground", "--destructive"];

interface Preset {
  name: string;
  dark: string;
  /** Darker, so that it stays readable on the light theme. */
  light: string;
}

const PRESETS: Preset[] = [
  { name: "Rojo actual", dark: "#ff453a", light: "#ff453a" },
  { name: "Escarlata", dark: "#ff2400", light: "#e02000" },
  { name: "Carmesí", dark: "#e5173f", light: "#c8102e" },
  { name: "Rojo neón", dark: "#ff0054", light: "#d90048" },
  { name: "Coral", dark: "#ff6f61", light: "#e5533f" },
  { name: "Bermellón", dark: "#ff5a1f", light: "#d9440b" },
  { name: "Verde hacker", dark: "#00ff41", light: "#008f24" },
  { name: "Verde terminal", dark: "#33d17a", light: "#12804a" },
];

type Choice = { preset: string } | { custom: string };

function readChoice(): Choice {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
    if (saved?.preset || saved?.custom) return saved;
  } catch {
    // fall back to the default
  }
  return { preset: PRESETS[0].name };
}

function channels(hex: string): number[] {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
}

function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((c) =>
    c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Whichever of near-black or white reads better on the colour. */
function textOn(hex: string): string {
  const l = luminance(hex);
  return (l + 0.05) / 0.057 > 1.05 / (l + 0.05) ? "#141414" : "#ffffff";
}

function isReddish(hex: string): boolean {
  const [r, g, b] = channels(hex);
  const max = Math.max(r, g, b);
  const delta = max - Math.min(r, g, b);
  if (max !== r || delta === 0) return false;
  const hue = 60 * ((g - b) / delta);
  return hue > -30 && hue < 30;
}

export function AccentPicker() {
  const { resolvedTheme } = useTheme();
  const [choice, setChoice] = useState<Choice>(readChoice);
  const [open, setOpen] = useState(true);

  const light = resolvedTheme === "light";
  const preset = "preset" in choice
    ? PRESETS.find((p) => p.name === choice.preset) ?? PRESETS[0]
    : null;
  const color = "custom" in choice ? choice.custom : preset![light ? "light" : "dark"];

  useEffect(() => {
    const style = document.documentElement.style;
    style.setProperty("--primary", color);
    style.setProperty("--ring", color);
    style.setProperty("--primary-foreground", textOn(color));
    // A red accent keeps the crimson error colour from index.css; any other
    // accent frees plain red for errors.
    if (isReddish(color)) style.removeProperty("--destructive");
    else style.setProperty("--destructive", light ? "#c81e1e" : "#ff453a");
    localStorage.setItem(STORAGE_KEY, JSON.stringify(choice));
    return () => PROPERTIES.forEach((p) => style.removeProperty(p));
  }, [choice, color, light]);

  return (
    <div className="fixed right-3 bottom-3 z-[100] flex flex-col items-end gap-2 text-xs">
      {open && (
        <div className="flex w-48 flex-col gap-0.5 rounded-xl border border-border bg-popover p-2 text-popover-foreground shadow-2xl">
          {PRESETS.map((p) => (
            <button
              key={p.name}
              type="button"
              onClick={() => setChoice({ preset: p.name })}
              aria-pressed={preset?.name === p.name}
              className="flex items-center gap-2 rounded-md px-2 py-1 text-left hover:bg-muted aria-pressed:bg-muted"
            >
              <span
                className="size-3 rounded-full"
                style={{ background: light ? p.light : p.dark }}
              />
              {p.name}
            </button>
          ))}
          <label className="flex items-center gap-2 rounded-md px-2 py-1 hover:bg-muted">
            <input
              type="color"
              value={color}
              onChange={(e) => setChoice({ custom: e.target.value })}
              className="size-4 cursor-pointer border-0 bg-transparent p-0"
            />
            Otro color
          </label>
          <span className="px-2 pt-1 font-mono text-muted-foreground select-text">
            {color}
          </span>
        </div>
      )}
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex items-center gap-2 rounded-full border border-border bg-popover px-3 py-1.5 text-popover-foreground shadow-lg"
      >
        <span className="size-3 rounded-full bg-primary" />
        {open ? "Ocultar colores" : "Colores"}
      </button>
    </div>
  );
}
