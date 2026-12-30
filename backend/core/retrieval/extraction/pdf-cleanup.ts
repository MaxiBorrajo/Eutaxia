// PDFs made with LaTeX, beamer slides above all, come out of the text layer
// with artifacts that hurt search: "sem´aforo" for "semáforo", the slide's
// footline after every page, and each overlay step of a slide as one more page.

const COMBINING: Record<string, string> = {
  "´": "́",
  "˜": "̃",
  "¨": "̈",
  "ˆ": "̂",
};
// Only letters the accent can sit on, so "it´s" keeps its apostrophe.
const SPLIT_ACCENT = /([´¨ˆ]) ?([aeiouAEIOUı])|(˜) ?([nNaoAO])/g;

/** LaTeX keeps accents as glyphs of their own: "sem´aforo", "Caracter´ısticas", "dise˜no". */
export function joinSplitAccents(text: string): string {
  return text
    .replace(SPLIT_ACCENT, (_, accent, letter, tilde, tildeLetter) => {
      const base = (letter ?? tildeLetter) === "ı" ? "i" : (letter ?? tildeLetter);
      return base + COMBINING[accent ?? tilde];
    })
    .normalize("NFC");
}

const linesOf = (page: string) => page.split("\n").map((line) => line.trim()).filter(Boolean);
// "3", "3 / 25", "Página 3 de 25". A line that merely starts or ends with a
// number ("Ejercicio 3") is content, so only bare page numbers go.
const PAGE_NUMBER = /^(p[aá]gina|page|p\.)?\s*\d+(\s*(\/|de|of)\s*\d+)?$/i;

/**
 * Strips running headers and footers, the same line opening or closing more
 * than half the pages, and bare page numbers at either end of a page. Pages
 * keep their place in the list, even when emptied.
 */
export function stripRunningLines(pages: string[]): string[] {
  if (pages.length < 4) return pages;
  const counts = new Map<string, number>();
  for (const page of pages) {
    const lines = linesOf(page);
    for (const edge of new Set([lines[0], lines[lines.length - 1]].filter(Boolean))) {
      counts.set(edge, (counts.get(edge) ?? 0) + 1);
    }
  }
  const running = new Set(
    [...counts].filter(([, n]) => n > pages.length / 2).map(([line]) => line),
  );
  const isRunning = (line: string) => {
    const trimmed = line.trim();
    return !trimmed || running.has(trimmed) || PAGE_NUMBER.test(trimmed);
  };
  return pages.map((page) => {
    const lines = page.split("\n");
    while (lines.length > 0 && isRunning(lines[0])) lines.shift();
    while (lines.length > 0 && isRunning(lines[lines.length - 1])) lines.pop();
    return lines.join("\n");
  });
}

function isSubsequence(small: string[], big: string[]): boolean {
  let next = 0;
  for (const line of big) if (next < small.length && line === small[next]) next++;
  return next === small.length;
}

/**
 * Pages whose every line is on the next page too, in order: a slide shown
 * again with one more item, as beamer overlays do. Dropping them loses no text.
 */
export function repeatedPages(pages: string[]): Set<number> {
  const repeated = new Set<number>();
  for (let i = 0; i + 1 < pages.length; i++) {
    const lines = linesOf(pages[i]);
    if (lines.length > 0 && isSubsequence(lines, linesOf(pages[i + 1]))) repeated.add(i);
  }
  return repeated;
}
