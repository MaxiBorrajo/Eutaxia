export type FileKind =
  | "image"
  | "pdf"
  | "word"
  | "sheet"
  | "slides"
  | "markdown"
  | "json"
  | "html"
  | "code"
  | "text"
  | "other";

/** Extension → highlight.js language, for code files shown with colors. */
const CODE_LANGUAGES: Record<string, string> = {
  py: "python",
  js: "javascript",
  mjs: "javascript",
  jsx: "javascript",
  ts: "typescript",
  tsx: "typescript",
  java: "java",
  c: "c",
  h: "c",
  cpp: "cpp",
  cs: "csharp",
  go: "go",
  rs: "rust",
  rb: "ruby",
  php: "php",
  sh: "bash",
  bash: "bash",
  ps1: "powershell",
  sql: "sql",
  css: "css",
  scss: "scss",
  xml: "xml",
  yaml: "yaml",
  yml: "yaml",
  toml: "ini",
  kt: "kotlin",
  swift: "swift",
};

export function extensionOf(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot === -1 ? "" : name.slice(dot + 1).toLowerCase();
}

export function fileKind(name: string, mimeType: string): FileKind {
  const extension = extensionOf(name);
  if (mimeType.startsWith("image/")) return "image";
  if (mimeType === "application/pdf" || extension === "pdf") return "pdf";
  if (["doc", "docx"].includes(extension) || mimeType.includes("wordprocessing")) return "word";
  if (["xls", "xlsx", "csv"].includes(extension) || mimeType.includes("spreadsheet") || mimeType === "text/csv") {
    return "sheet";
  }
  if (["ppt", "pptx"].includes(extension) || mimeType.includes("presentation")) return "slides";
  if (["md", "markdown"].includes(extension) || mimeType === "text/markdown") return "markdown";
  if (extension === "json" || mimeType === "application/json") return "json";
  if (["html", "htm"].includes(extension) || mimeType === "text/html") return "html";
  if (extension in CODE_LANGUAGES) return "code";
  if (mimeType.startsWith("text/")) return "text";
  return "other";
}

export function codeLanguage(name: string): string {
  const extension = extensionOf(name);
  return CODE_LANGUAGES[extension] ?? (extension === "json" ? "json" : extension === "html" ? "html" : "");
}

/** Tile color for each kind, in the spirit of the usual app colors (red PDF, blue Word, green sheets). */
export const KIND_STYLES: Record<FileKind, string> = {
  image: "bg-chart-4/15 text-chart-4",
  pdf: "bg-chart-3/15 text-chart-3",
  word: "bg-chart-1/15 text-chart-1",
  sheet: "bg-chart-2/15 text-chart-2",
  slides: "bg-chart-3/15 text-chart-3",
  markdown: "bg-chart-5/15 text-chart-5",
  json: "bg-chart-3/15 text-chart-3",
  html: "bg-chart-1/15 text-chart-1",
  code: "bg-chart-4/15 text-chart-4",
  text: "bg-chart-5/15 text-chart-5",
  other: "bg-chart-5/15 text-chart-5",
};

export function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
