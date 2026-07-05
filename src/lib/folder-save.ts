import JSZip from "jszip";
import {
  getDownloadFilename,
  getUniqueDownloadFilename,
  type TranscriptExport,
} from "@/lib/youtube";

export interface SavedFile {
  filename: string;
  payload: TranscriptExport;
}

export function supportsDirectoryPicker(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.showDirectoryPicker === "function"
  );
}

export async function pickDirectory(): Promise<FileSystemDirectoryHandle> {
  if (!supportsDirectoryPicker() || !window.showDirectoryPicker) {
    throw new Error("UNSUPPORTED_DIRECTORY_PICKER");
  }

  return window.showDirectoryPicker({ mode: "readwrite" });
}

export async function saveFileToDirectory(
  directoryHandle: FileSystemDirectoryHandle,
  payload: TranscriptExport,
  usedNames: Set<string>,
): Promise<string> {
  const filename = getUniqueDownloadFilename(payload.title, usedNames);
  const fileHandle = await directoryHandle.getFileHandle(filename, {
    create: true,
  });
  const writable = await fileHandle.createWritable();
  await writable.write(JSON.stringify(payload, null, 2));
  await writable.close();
  return filename;
}

export async function saveFilesToDirectory(
  directoryHandle: FileSystemDirectoryHandle,
  files: SavedFile[],
): Promise<void> {
  const usedNames = new Set<string>();

  for (const file of files) {
    await saveFileToDirectory(directoryHandle, file.payload, usedNames);
  }
}

export async function downloadFilesAsZip(
  files: SavedFile[],
  zipName: string,
): Promise<void> {
  const zip = new JSZip();
  const usedNames = new Set<string>();

  for (const file of files) {
    const filename = getUniqueDownloadFilename(file.payload.title, usedNames);
    zip.file(filename, JSON.stringify(file.payload, null, 2));
  }

  const blob = await zip.generateAsync({ type: "blob" });
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = getDownloadFilename(zipName).replace(/\.json$/, ".zip");
  anchor.click();
  URL.revokeObjectURL(objectUrl);
}

export function getFolderAccessErrorMessage(error: unknown): string {
  if (error instanceof DOMException && error.name === "AbortError") {
    return "Folder selection was cancelled. Choose a folder to save your JSON files.";
  }

  if (error instanceof DOMException && error.name === "NotAllowedError") {
    return "Folder access was denied. Allow folder access and try again.";
  }

  if (error instanceof Error && error.message === "UNSUPPORTED_DIRECTORY_PICKER") {
    return "Your browser does not support choosing a save folder. A ZIP download will be used instead.";
  }

  return "Unable to access the selected folder. Please try again.";
}
