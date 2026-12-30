import { extractImages, extractText, getDocumentProxy } from "unpdf";
import { scanMarker, type ExtractedDocument, type ScanSource } from "./scanned-content.ts";
import { joinSplitAccents, repeatedPages, stripRunningLines } from "./pdf-cleanup.ts";

type PDFDocumentProxy = Awaited<ReturnType<typeof getDocumentProxy>>;

// Below this a page has no real text layer: at most a page number or a stamp.
const MIN_PAGE_TEXT_CHARS = 25;

async function paintsImages(pdf: PDFDocumentProxy, page: number): Promise<boolean> {
  try {
    return (await extractImages(pdf, page)).length > 0;
  } catch {
    // Unreadable images are still images: let OCR try the rendered page.
    return true;
  }
}

/**
 * Reads the text layer page by page. A page with almost no text but with an
 * image is a scan: it gets a marker where OCR text will go. Blank pages don't.
 * Split accents are joined, and running headers, footers and repeated slides
 * are left out (`pdf-cleanup.ts`).
 */
export async function extractTextFromPdf(
  bytes: Uint8Array,
): Promise<ExtractedDocument> {
  // pdf.js takes ownership of the buffer it is given.
  const pdf = await getDocumentProxy(bytes.slice());
  const { text: pages } = await extractText(pdf, { mergePages: false });
  const raw = pages.map((text) => text.trim());
  const cleaned = stripRunningLines(raw.map(joinSplitAccents)).map((text) => text.trim());
  const repeated = repeatedPages(cleaned);

  const sections: string[] = [];
  const sources: ScanSource[] = [];
  for (let i = 0; i < raw.length; i++) {
    const page = i + 1;
    const text = cleaned[i];
    // Judged on the page as it came: a title slide is short once its footline goes.
    if (raw[i].length < MIN_PAGE_TEXT_CHARS && await paintsImages(pdf, page)) {
      const key = `p${page}`;
      sources.push({ key, label: `Page ${page}`, page });
      sections.push(text ? `${text}\n${scanMarker(key)}` : scanMarker(key));
    } else if (text && !repeated.has(i)) {
      sections.push(text);
    }
  }
  return { text: sections.join("\n\n"), sources };
}
