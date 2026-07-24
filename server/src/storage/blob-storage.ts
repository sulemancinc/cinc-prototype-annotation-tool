import { list, put } from "@vercel/blob";
import type { CsvRead, Storage } from "./index.js";

const CSV_KEY = "annotations/current.csv";
const TAGS_KEY = "annotations/failure-modes.json";

async function fetchBlobText(pathname: string): Promise<string | null> {
  const { blobs } = await list({ prefix: pathname });
  const match = blobs.find((b) => b.pathname === pathname);
  if (!match) return null;
  const res = await fetch(match.url, { cache: "no-store" });
  if (!res.ok) throw new Error(`Blob fetch ${pathname} failed: ${res.status}`);
  return await res.text();
}

export function createBlobStorage(): Storage {
  return {
    kind: "blob",
    describe: () => "vercel-blob",

    async readCsv(): Promise<CsvRead> {
      const text = await fetchBlobText(CSV_KEY);
      if (text === null) {
        throw new Error(
          `CSV not found in Blob at "${CSV_KEY}". Run \`pnpm tsx scripts/seed-blob.ts <path-to-csv>\` to seed it.`,
        );
      }
      return { text, fileName: "annotations.csv" };
    },

    async writeCsv(text) {
      await put(CSV_KEY, text, {
        access: "public",
        contentType: "text/csv; charset=utf-8",
        addRandomSuffix: false,
        allowOverwrite: true,
      });
      return { backupRef: null };
    },

    async replaceCsvFromUpload(text, _originalName) {
      const result = await put(CSV_KEY, text, {
        access: "public",
        contentType: "text/csv; charset=utf-8",
        addRandomSuffix: false,
        allowOverwrite: true,
      });
      return { ref: result.url };
    },

    async readFailureModes(): Promise<string[] | null> {
      const text = await fetchBlobText(TAGS_KEY);
      if (text === null) return null;
      const parsed = JSON.parse(text);
      if (!Array.isArray(parsed)) throw new Error(`${TAGS_KEY}: expected JSON array`);
      return parsed.map((t) => String(t));
    },

    async writeFailureModes(tags) {
      await put(TAGS_KEY, JSON.stringify(tags, null, 2) + "\n", {
        access: "public",
        contentType: "application/json; charset=utf-8",
        addRandomSuffix: false,
        allowOverwrite: true,
      });
    },
  };
}
