import { createFsStorage, type FsStorageOptions } from "./fs-storage.js";
import { createBlobStorage } from "./blob-storage.js";

export interface CsvRead {
  text: string;
  fileName: string;
}

export interface Storage {
  readonly kind: "fs" | "blob";
  readCsv(): Promise<CsvRead>;
  writeCsv(text: string, opts?: { writeBackup?: boolean }): Promise<{ backupRef: string | null }>;
  replaceCsvFromUpload(text: string, originalName: string): Promise<{ ref: string }>;
  readFailureModes(): Promise<string[] | null>;
  writeFailureModes(tags: string[]): Promise<void>;
  describe(): string;
}

export function getStorage(fsOptions?: FsStorageOptions): Storage {
  const explicit = process.env.STORAGE_BACKEND?.toLowerCase();
  if (explicit === "blob") return createBlobStorage();
  if (explicit === "fs") {
    if (!fsOptions) throw new Error("STORAGE_BACKEND=fs but no fs options provided");
    return createFsStorage(fsOptions);
  }
  if (process.env.BLOB_READ_WRITE_TOKEN) return createBlobStorage();
  if (!fsOptions) {
    throw new Error(
      "No storage backend configured. Set BLOB_READ_WRITE_TOKEN for Vercel Blob, or provide fs options for local disk.",
    );
  }
  return createFsStorage(fsOptions);
}
