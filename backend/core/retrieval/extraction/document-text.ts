import { join } from "node:path";
import { extractTextFromPdf } from "./pdf-text-extractor.ts";
import { extractTextFromExcel } from "./excel-text-extractor.ts";
import {
  extractTextFromDocx,
  extractTextFromPptx,
} from "./office-text-extractor.ts";
import {
  composeScannedText,
  type ExtractedDocument,
  imageDocument,
  type ScanState,
  type StoredFile,
} from "./scanned-content.ts";
import {
  isDocxMimeType,
  isExcelMimeType,
  isImageMimeType,
  isPdfMimeType,
  isPptxMimeType,
  isTextMimeType,
} from "./mime-types.ts";

type TextExtractor = (
  bytes: Uint8Array,
) => string | ExtractedDocument | Promise<string | ExtractedDocument>;

function textExtractorFor(mimeType: string): TextExtractor | undefined {
  if (isPdfMimeType(mimeType)) return extractTextFromPdf;
  if (isExcelMimeType(mimeType)) return extractTextFromExcel;
  if (isDocxMimeType(mimeType)) return extractTextFromDocx;
  if (isPptxMimeType(mimeType)) return extractTextFromPptx;
  // Read by OCR for models that cannot see images.
  if (isImageMimeType(mimeType)) return imageDocument;
  return undefined;
}

/**
 * The text of a file, read once on upload. Undefined for plain text formats,
 * which are read as they are.
 */
export async function extractDocument(
  bytes: Uint8Array,
  mimeType: string,
): Promise<ExtractedDocument | undefined> {
  const extractor = textExtractorFor(mimeType);
  if (!extractor) return undefined;
  const extracted = await extractor(bytes);
  return typeof extracted === "string"
    ? { text: extracted, sources: [] }
    : extracted;
}

/** A file saved with the text extracted from it on upload. */
export interface StoredDocument extends StoredFile {
  extractedTextPath: string | null;
  scan: ScanState | null;
}

/** `imaged`: scanned sources sent as images, so their OCR text is left out. */
export async function documentText(
  dataDir: string,
  document: StoredDocument,
  imaged: Set<string> = new Set(),
): Promise<string | undefined> {
  let text: string | undefined;
  if (isTextMimeType(document.mimeType)) {
    text = await Deno.readTextFile(join(dataDir, document.storagePath));
  } else if (document.extractedTextPath) {
    text = await Deno.readTextFile(join(dataDir, document.extractedTextPath));
  }
  return text !== undefined && document.scan
    ? composeScannedText(text, document.scan, imaged)
    : text;
}
