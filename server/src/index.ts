import Fastify from "fastify";
import cors from "@fastify/cors";
import multipart from "@fastify/multipart";
import { resolve, dirname, join, basename } from "node:path";
import { fileURLToPath } from "node:url";
import { createReadStream, existsSync, mkdirSync, statSync, writeFileSync, renameSync } from "node:fs";
import { loadCsv, saveCsv, startNewCsvSession } from "./csv.js";
import * as failureModes from "./failure-modes.js";
import type { ConversationRow, ConversationSummary, AnnotationUpdate } from "./types.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const UPLOAD_DIR = process.env.CSV_UPLOAD_DIR ?? join(HERE, "..", "data", "csvs");
const DEFAULT_CSV = resolve(
  HERE,
  "../../..",
  "_SELECT_conv_conversation_id_AS_conversation_id_inbound_received_202607091253_plaintext (1).csv",
);

function resolveCsvPath(): string {
  const fromEnv = process.env.CSV_PATH;
  const fromArg = process.argv[2];
  if (fromArg) return resolve(fromArg);
  if (fromEnv) return resolve(fromEnv);
  return DEFAULT_CSV;
}

let csvPath = resolveCsvPath();
if (!existsSync(csvPath)) {
  console.error(`[server] CSV not found at: ${csvPath}`);
  console.error(`[server] Pass a path via CSV_PATH env or as first CLI arg.`);
  process.exit(1);
}

console.log(`[server] Loading CSV: ${csvPath}`);
let loaded = loadCsv(csvPath);
let rows: ConversationRow[] = loaded.rows;
console.log(
  `[server] Loaded ${rows.length} rows. Annotation columns ${
    loaded.hadAnnotationColumns ? "already present" : "will be added on first save"
  }.`,
);

const tagsPath = process.env.TAGS_PATH ?? join(HERE, "..", "data", "failure-modes.json");
const tagStore = failureModes.load(tagsPath);
console.log(`[server] Failure-mode taxonomy: ${tagStore.tags.length} tags @ ${tagStore.path}`);

function makePreview(text: string, maxLen = 240): string {
  const stripped = text.replace(/\r?\n/g, " ").replace(/\s+/g, " ").trim();
  if (stripped.length <= maxLen) return stripped;
  return stripped.slice(0, maxLen) + "…";
}

function toSummary(r: ConversationRow, i: number): ConversationSummary {
  return {
    row_index: i,
    conversation_id: r.conversation_id,
    message_received_at: r.message_received_at,
    draft_status: r.draft_status,
    is_draft_edited: r.is_draft_edited,
    annotation_failure_modes: r.annotation_failure_modes,
    annotation_severity: r.annotation_severity,
    annotation_status: r.annotation_status || "unreviewed",
    annotated_at: r.annotated_at,
    preview: makePreview(r.message_received),
  };
}

function parseIndex(raw: string): number | null {
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 0 || n >= rows.length) return null;
  return n;
}

function safeUploadName(original: string): string {
  const base = basename(original) || "upload.csv";
  const cleaned = base.replace(/[^A-Za-z0-9._-]+/g, "_");
  const stamp = new Date()
    .toISOString()
    .replace(/[:.]/g, "-")
    .replace("T", "_")
    .replace(/Z$/, "");
  const withExt = /\.csv$/i.test(cleaned) ? cleaned : `${cleaned}.csv`;
  return `${stamp}__${withExt}`;
}

const app = Fastify({ logger: false });
await app.register(cors, { origin: true });
await app.register(multipart, {
  limits: { fileSize: 100 * 1024 * 1024 }, // 100 MB
});

app.get("/api/health", async () => ({ ok: true, rows: rows.length, csvPath }));

app.get("/api/csv/status", async () => ({
  csvPath,
  rowCount: rows.length,
  hadAnnotationColumns: loaded.hadAnnotationColumns,
  fileName: basename(csvPath),
}));

app.get("/api/csv/download", async (_req, reply) => {
  if (!existsSync(csvPath)) {
    reply.code(404);
    return { error: "CSV missing on disk" };
  }
  const filename = downloadName(basename(csvPath));
  reply
    .header("Content-Type", "text/csv; charset=utf-8")
    .header("Content-Disposition", `attachment; filename="${filename}"`)
    .header("Content-Length", String(statSync(csvPath).size))
    .header("Cache-Control", "no-store");
  return reply.send(createReadStream(csvPath));
});

function downloadName(fileName: string): string {
  const stamp = new Date().toISOString().slice(0, 10);
  const base = fileName.replace(/\.csv$/i, "");
  return `${base}.annotated-${stamp}.csv`;
}

app.post("/api/csv", async (req, reply) => {
  const part = await req.file();
  if (!part) {
    reply.code(400);
    return { error: "No file uploaded" };
  }
  const originalName = part.filename ?? "upload.csv";
  if (!/\.csv$/i.test(originalName)) {
    reply.code(400);
    return { error: "Only .csv files are accepted" };
  }

  mkdirSync(UPLOAD_DIR, { recursive: true });
  const destName = safeUploadName(originalName);
  const destPath = join(UPLOAD_DIR, destName);

  // Stream to a temp file, then atomically rename into place
  const tmp = join(UPLOAD_DIR, `.${destName}.tmp-${process.pid}-${Date.now()}`);
  try {
    const buf = await part.toBuffer();
    writeFileSync(tmp, buf);

    // Validate parseable before committing to swap
    const testLoad = loadCsv(tmp);
    if (testLoad.rows.length === 0) {
      reply.code(400);
      return { error: "CSV loaded but has zero data rows" };
    }

    renameSync(tmp, destPath);

    // Swap in-memory state; future annotation saves target the new file.
    csvPath = destPath;
    loaded = testLoad;
    rows = loaded.rows;
    startNewCsvSession();

    console.log(
      `[server] Switched active CSV to ${destPath} (${rows.length} rows; annotations columns ${
        loaded.hadAnnotationColumns ? "present" : "will be added on first save"
      })`,
    );

    return {
      ok: true,
      csvPath: destPath,
      rowCount: rows.length,
      hadAnnotationColumns: loaded.hadAnnotationColumns,
      fileName: basename(destPath),
    };
  } catch (err) {
    if (existsSync(tmp)) {
      try {
        renameSync(tmp, `${tmp}.failed`);
      } catch {
        // ignore
      }
    }
    reply.code(400);
    return { error: (err as Error).message };
  }
});

app.get("/api/failure-modes", async () => ({ tags: tagStore.tags }));

app.post<{ Body: { tag: string } }>("/api/failure-modes", async (req, reply) => {
  try {
    const result = failureModes.addTag(tagStore, req.body?.tag ?? "");
    return { ok: true, ...result, tags: tagStore.tags };
  } catch (err) {
    reply.code(400);
    return { error: (err as Error).message };
  }
});

app.delete<{ Params: { tag: string } }>("/api/failure-modes/:tag", async (req) => {
  const result = failureModes.removeTag(tagStore, req.params.tag);
  return { ok: true, ...result, tags: tagStore.tags };
});

app.put<{ Body: { tags: string[] } }>("/api/failure-modes/reorder", async (req, reply) => {
  try {
    const result = failureModes.reorderTags(tagStore, req.body?.tags ?? []);
    return { ok: true, tags: result.tags };
  } catch (err) {
    reply.code(400);
    return { error: (err as Error).message };
  }
});

app.get("/api/conversations", async () => rows.map((r, i) => toSummary(r, i)));

app.get<{ Params: { index: string } }>("/api/conversations/:index", async (req, reply) => {
  const idx = parseIndex(req.params.index);
  if (idx === null) {
    reply.code(404);
    return { error: "Not found" };
  }
  return { row_index: idx, ...rows[idx] };
});

const ALLOWED_SEVERITY = new Set(["", "low", "medium", "high"]);
const ALLOWED_STATUS = new Set(["", "unreviewed", "reviewed", "flagged"]);

app.put<{ Params: { index: string }; Body: AnnotationUpdate }>(
  "/api/conversations/:index/annotation",
  async (req, reply) => {
    const idx = parseIndex(req.params.index);
    if (idx === null) {
      reply.code(404);
      return { error: "Not found" };
    }
    const row = rows[idx];
    const body = req.body ?? {};

    if (body.annotation_severity !== undefined && !ALLOWED_SEVERITY.has(body.annotation_severity)) {
      reply.code(400);
      return { error: "Invalid annotation_severity" };
    }
    if (body.annotation_status !== undefined && !ALLOWED_STATUS.has(body.annotation_status)) {
      reply.code(400);
      return { error: "Invalid annotation_status" };
    }

    if (body.annotation_failure_modes !== undefined)
      row.annotation_failure_modes = body.annotation_failure_modes;
    if (body.annotation_notes !== undefined) row.annotation_notes = body.annotation_notes;
    if (body.annotation_severity !== undefined) row.annotation_severity = body.annotation_severity;
    if (body.annotation_status !== undefined) row.annotation_status = body.annotation_status;
    row.annotated_at = new Date().toISOString();

    try {
      const { backupPath } = saveCsv(csvPath, rows);
      if (backupPath) console.log(`[server] Session backup written: ${backupPath}`);
      return { ok: true, row: { row_index: idx, ...row } };
    } catch (err) {
      req.log.error(err);
      reply.code(500);
      return { error: (err as Error).message };
    }
  },
);

const port = Number(process.env.PORT ?? 5174);
app
  .listen({ port, host: "127.0.0.1" })
  .then(() => console.log(`[server] Listening on http://127.0.0.1:${port}`))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
