import { readFileSync, writeFileSync, renameSync, existsSync, copyFileSync } from "node:fs";
import { dirname, basename, join } from "node:path";
import Papa from "papaparse";
import {
  ALL_COLUMNS,
  ANNOTATION_COLUMNS,
  ORIGINAL_COLUMNS,
  type ConversationRow,
} from "./types.js";

export interface LoadedCsv {
  rows: ConversationRow[];
  originalPath: string;
  hadAnnotationColumns: boolean;
}

const CRLF = "\r\n";

export function loadCsv(path: string): LoadedCsv {
  const raw = readFileSync(path, "utf8");
  const parsed = Papa.parse<Record<string, string>>(raw, {
    header: true,
    skipEmptyLines: false,
    dynamicTyping: false,
  });

  if (parsed.errors.length > 0) {
    const fatal = parsed.errors.filter((e) => e.type !== "FieldMismatch");
    if (fatal.length > 0) {
      throw new Error(`CSV parse errors: ${JSON.stringify(fatal.slice(0, 3))}`);
    }
  }

  const headerFields = parsed.meta.fields ?? [];
  for (const required of ORIGINAL_COLUMNS) {
    if (!headerFields.includes(required)) {
      throw new Error(`CSV missing required column: ${required}`);
    }
  }
  const hadAnnotationColumns = ANNOTATION_COLUMNS.every((c) => headerFields.includes(c));

  const rows: ConversationRow[] = (parsed.data as Record<string, string>[])
    .filter((r) => (r.conversation_id ?? "").length > 0)
    .map((r) => {
      const row: Record<string, string> = {};
      for (const c of ALL_COLUMNS) row[c] = r[c] ?? "";
      return row as unknown as ConversationRow;
    });

  return { rows, originalPath: path, hadAnnotationColumns };
}

let backupCreatedForSession = false;

function ensureSessionBackup(path: string): string | null {
  if (backupCreatedForSession) return null;
  const dir = dirname(path);
  const base = basename(path);
  const stamp = new Date()
    .toISOString()
    .replace(/[:.]/g, "-")
    .replace("T", "_")
    .replace(/Z$/, "");
  const backupPath = join(dir, `${base}.backup-${stamp}.csv`);
  copyFileSync(path, backupPath);
  backupCreatedForSession = true;
  return backupPath;
}

export function saveCsv(path: string, rows: ConversationRow[]): { backupPath: string | null } {
  const backupPath = existsSync(path) ? ensureSessionBackup(path) : null;

  const output = Papa.unparse(
    rows.map((r) => {
      const ordered: Record<string, string> = {};
      for (const c of ALL_COLUMNS) ordered[c] = r[c] ?? "";
      return ordered;
    }),
    {
      columns: [...ALL_COLUMNS],
      newline: CRLF,
      quotes: (value, columnName) => needsQuote(String(value ?? ""), String(columnName ?? "")),
    },
  );

  const finalOutput = output.endsWith(CRLF) ? output : output + CRLF;

  const dir = dirname(path);
  const tmp = join(dir, `.${basename(path)}.tmp-${process.pid}-${Date.now()}`);
  writeFileSync(tmp, finalOutput, "utf8");
  renameSync(tmp, path);

  return { backupPath };
}

function needsQuote(value: string, _column: string): boolean {
  return /[",\r\n]/.test(value);
}

export function resetBackupFlagForTests() {
  backupCreatedForSession = false;
}

// Reset the session backup flag when the loaded CSV changes, so the first
// annotation-save on the new file writes a fresh backup.
export function startNewCsvSession() {
  backupCreatedForSession = false;
}
