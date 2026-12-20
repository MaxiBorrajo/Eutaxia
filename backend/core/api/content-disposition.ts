// The plain filename is ASCII for old clients; filename* keeps accents and spaces.
// `inline` shows the file in the page (a PDF in its viewer) instead of downloading it.
export function contentDisposition(fileName: string, inline = false): string {
  const ascii = fileName.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  return `${inline ? "inline" : "attachment"}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
}
