import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import type { Storage, CsvRead } from "./index.js";

export interface FsStorageOptions {
  csvPath: string;
  failureModesPath: string;
  uploadDir?: string;
}

let backupCreatedForSession = false;

export function resetBackupFlagForTests() {
  backupCreatedForSession = false;
}

export function startNewCsvSession() {
  backupCreatedForSession = false;
}

export interface FsStorage extends Storage {
  readonly kind: "fs";
  currentPath(): string;
}

export function createFsStorage(options?: FsStorageOptions): FsStorage {
  if (!options) {
    throw new Error("fs storage requires csvPath and failureModesPath options");
  }
  let csvPath = resolve(options.csvPath);
  const failureModesPath = resolve(options.failureModesPath);
  const uploadDir = resolve(options.uploadDir ?? dirname(csvPath));

  return {
    kind: "fs",
    describe: () => `fs(${csvPath})`,
    currentPath: () => csvPath,

    async readCsv(): Promise<CsvRead> {
      if (!existsSync(csvPath)) throw new Error(`CSV not found at: ${csvPath}`);
      return { text: readFileSync(csvPath, "utf8"), fileName: basename(csvPath) };
    },

    async writeCsv(text, opts) {
      const writeBackup = opts?.writeBackup ?? true;
      let backupRef: string | null = null;
      if (writeBackup && !backupCreatedForSession && existsSync(csvPath)) {
        const dir = dirname(csvPath);
        const base = basename(csvPath);
        const stamp = new Date()
          .toISOString()
          .replace(/[:.]/g, "-")
          .replace("T", "_")
          .replace(/Z$/, "");
        backupRef = join(dir, `${base}.backup-${stamp}.csv`);
        copyFileSync(csvPath, backupRef);
        backupCreatedForSession = true;
      }
      const dir = dirname(csvPath);
      const tmp = join(dir, `.${basename(csvPath)}.tmp-${process.pid}-${Date.now()}`);
      writeFileSync(tmp, text, "utf8");
      renameSync(tmp, csvPath);
      return { backupRef };
    },

    async readFailureModes() {
      if (!existsSync(failureModesPath)) return null;
      const raw = readFileSync(failureModesPath, "utf8");
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) throw new Error(`${failureModesPath}: expected JSON array`);
      return parsed.map((t) => String(t));
    },

    async writeFailureModes(tags) {
      mkdirSync(dirname(failureModesPath), { recursive: true });
      const tmp = join(
        dirname(failureModesPath),
        `.${basename(failureModesPath)}.tmp-${process.pid}-${Date.now()}`,
      );
      writeFileSync(tmp, JSON.stringify(tags, null, 2) + "\n", "utf8");
      renameSync(tmp, failureModesPath);
    },

    async replaceCsvFromUpload(text, originalName) {
      mkdirSync(uploadDir, { recursive: true });
      const cleaned = originalName.replace(/[^A-Za-z0-9._-]+/g, "_") || "upload.csv";
      const withExt = /\.csv$/i.test(cleaned) ? cleaned : `${cleaned}.csv`;
      const stamp = new Date()
        .toISOString()
        .replace(/[:.]/g, "-")
        .replace("T", "_")
        .replace(/Z$/, "");
      const destName = `${stamp}__${withExt}`;
      const destPath = join(uploadDir, destName);
      const tmp = join(uploadDir, `.${destName}.tmp-${process.pid}-${Date.now()}`);
      writeFileSync(tmp, text, "utf8");
      renameSync(tmp, destPath);
      csvPath = destPath;
      backupCreatedForSession = false;
      return { ref: destPath };
    },
  };
}
