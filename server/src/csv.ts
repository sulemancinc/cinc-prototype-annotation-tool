import Papa from "papaparse";
import {
  ALL_COLUMNS,
  ANNOTATION_COLUMNS,
  ORIGINAL_COLUMNS,
  type ConversationRow,
} from "./types.js";
import type { Storage } from "./storage/index.js";

export interface LoadedCsv {
  rows: ConversationRow[];
  fileName: string;
  hadAnnotationColumns: boolean;
}

const CRLF = "\r\n";

export function parseCsvText(text: string): { rows: ConversationRow[]; hadAnnotationColumns: boolean } {
  const parsed = Papa.parse<Record<string, string>>(text, {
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

  return { rows, hadAnnotationColumns };
}

export async function loadCsv(storage: Storage): Promise<LoadedCsv> {
  const { text, fileName } = await storage.readCsv();
  if (!text.trim()) {
    return { rows: [], fileName, hadAnnotationColumns: false };
  }
  const { rows, hadAnnotationColumns } = parseCsvText(text);
  return { rows, fileName, hadAnnotationColumns };
}

export function serializeCsv(rows: ConversationRow[]): string {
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
  return output.endsWith(CRLF) ? output : output + CRLF;
}

export async function saveCsv(
  storage: Storage,
  rows: ConversationRow[],
): Promise<{ backupRef: string | null }> {
  return await storage.writeCsv(serializeCsv(rows));
}

function needsQuote(value: string, _column: string): boolean {
  return /[",\r\n]/.test(value);
}
