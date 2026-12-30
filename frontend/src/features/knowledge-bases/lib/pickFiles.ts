import { ACCEPTED_ATTACHMENT_TYPES } from "@/features/chats/api/attachments";
import { extensionOf } from "@/features/chats/lib/fileKind";

const SUPPORTED_EXTENSIONS = new Set(ACCEPTED_ATTACHMENT_TYPES.split(",").map((e) => e.slice(1)));
// Files the OS leaves in folders; nobody means to upload them.
const SYSTEM_FILES = new Set(["thumbs.db", "desktop.ini"]);

export interface PickedFile {
  file: File;
  /** Where it sits inside the chosen folder ("Unidad 1/Clase 04.pdf"); a loose file's own name. */
  path: string;
}

export interface PickedFiles {
  files: PickedFile[];
  /** Files of a type that cannot be indexed, left out before uploading. */
  leftOut: string[];
}

function sortOut(picked: PickedFile[]): PickedFiles {
  const files: PickedFile[] = [];
  const leftOut: string[] = [];
  for (const item of picked) {
    const name = item.file.name;
    if (name.startsWith(".") || SYSTEM_FILES.has(name.toLowerCase())) continue;
    if (SUPPORTED_EXTENSIONS.has(extensionOf(name))) files.push(item);
    else leftOut.push(item.path);
  }
  // "Clase 2" before "Clase 10".
  files.sort((a, b) => a.path.localeCompare(b.path, undefined, { numeric: true }));
  return { files, leftOut };
}

/** The chosen folder's own name is left out of the path: the source already says what it is. */
function withoutRootFolder(relativePath: string): string {
  const slash = relativePath.indexOf("/");
  return slash === -1 ? relativePath : relativePath.slice(slash + 1);
}

/** From a file input. A folder input gives each file its path, starting with the folder. */
export function pickFromInput(list: FileList | File[]): PickedFiles {
  return sortOut(
    Array.from(list, (file) => ({
      file,
      path: file.webkitRelativePath ? withoutRootFolder(file.webkitRelativePath) : file.name,
    })),
  );
}

function fileOf(entry: FileSystemFileEntry): Promise<File> {
  return new Promise((resolve, reject) => entry.file(resolve, reject));
}

async function entriesOf(directory: FileSystemDirectoryEntry): Promise<FileSystemEntry[]> {
  const reader = directory.createReader();
  const entries: FileSystemEntry[] = [];
  // Each call returns at most about 100 entries, so read until one comes back empty.
  for (;;) {
    const batch = await new Promise<FileSystemEntry[]>((resolve, reject) =>
      reader.readEntries(resolve, reject)
    );
    if (batch.length === 0) return entries;
    entries.push(...batch);
  }
}

async function collect(entry: FileSystemEntry, prefix: string, out: PickedFile[]): Promise<void> {
  if (entry.isFile) {
    const file = await fileOf(entry as FileSystemFileEntry);
    out.push({ file, path: `${prefix}${file.name}` });
    return;
  }
  for (const child of await entriesOf(entry as FileSystemDirectoryEntry)) {
    await collect(child, child.isDirectory ? `${prefix}${child.name}/` : prefix, out);
  }
}

/** The dropped entries, files and folders alike; folders are walked into with their subfolders. */
export async function pickFromEntries(entries: FileSystemEntry[]): Promise<PickedFiles> {
  const picked: PickedFile[] = [];
  for (const entry of entries) await collect(entry, "", picked);
  return sortOut(picked);
}

// A whole folder goes up in several requests, so none of them carries hundreds of MB.
const MAX_BATCH_FILES = 10;
const MAX_BATCH_BYTES = 100 * 1024 * 1024;

/** Groups the files into requests of at most 10 files and 100MB; a bigger file goes alone. */
export function uploadBatches(files: File[]): File[][] {
  const batches: File[][] = [];
  let current: File[] = [];
  let bytes = 0;
  for (const file of files) {
    if (current.length > 0 && (current.length === MAX_BATCH_FILES || bytes + file.size > MAX_BATCH_BYTES)) {
      batches.push(current);
      current = [];
      bytes = 0;
    }
    current.push(file);
    bytes += file.size;
  }
  if (current.length > 0) batches.push(current);
  return batches;
}

/**
 * What was dropped. The entries have to be taken before the drop event ends,
 * which this does before its first await; call it straight from the handler.
 */
export function pickFromDrop(data: DataTransfer): Promise<PickedFiles> {
  const entries = Array.from(data.items ?? [])
    .map((item) => item.webkitGetAsEntry?.())
    .filter((entry): entry is FileSystemEntry => !!entry);
  return entries.length > 0
    ? pickFromEntries(entries)
    : Promise.resolve(pickFromInput(data.files));
}
