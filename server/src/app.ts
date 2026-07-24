import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import multipart from "@fastify/multipart";
import { basename } from "node:path";
import { loadCsv, parseCsvText, saveCsv, serializeCsv } from "./csv.js";
import * as failureModes from "./failure-modes.js";
import type { Storage } from "./storage/index.js";
import type { AnnotationUpdate, ConversationRow, ConversationSummary } from "./types.js";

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

function downloadName(fileName: string): string {
  const stamp = new Date().toISOString().slice(0, 10);
  const base = fileName.replace(/\.csv$/i, "");
  return `${base}.annotated-${stamp}.csv`;
}

const ALLOWED_SEVERITY = new Set(["", "low", "medium", "high"]);
const ALLOWED_STATUS = new Set(["", "unreviewed", "reviewed", "flagged"]);

interface CsvState {
  rows: ConversationRow[];
  fileName: string;
  hadAnnotationColumns: boolean;
}

export async function createApp(storage: Storage): Promise<FastifyInstance> {
  const initial = await loadCsv(storage);
  const state: CsvState = {
    rows: initial.rows,
    fileName: initial.fileName,
    hadAnnotationColumns: initial.hadAnnotationColumns,
  };

  function parseIndex(raw: string): number | null {
    const n = Number(raw);
    if (!Number.isInteger(n) || n < 0 || n >= state.rows.length) return null;
    return n;
  }

  const app = Fastify({ logger: false });
  await app.register(cors, { origin: true });
  await app.register(multipart, { limits: { fileSize: 100 * 1024 * 1024 } });

  app.get("/api/health", async () => ({
    ok: true,
    rows: state.rows.length,
    storage: storage.describe(),
  }));

  app.get("/api/csv/status", async () => ({
    csvPath: storage.describe(),
    rowCount: state.rows.length,
    hadAnnotationColumns: state.hadAnnotationColumns,
    fileName: state.fileName,
  }));

  app.get("/api/csv/download", async (_req, reply) => {
    const csv = serializeCsv(state.rows);
    const filename = downloadName(state.fileName || "annotations.csv");
    reply
      .header("Content-Type", "text/csv; charset=utf-8")
      .header("Content-Disposition", `attachment; filename="${filename}"`)
      .header("Cache-Control", "no-store");
    return reply.send(csv);
  });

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
    try {
      const buf = await part.toBuffer();
      const text = buf.toString("utf8");
      const parsed = parseCsvText(text);
      if (parsed.rows.length === 0) {
        reply.code(400);
        return { error: "CSV loaded but has zero data rows" };
      }
      const { ref } = await storage.replaceCsvFromUpload(text, originalName);
      state.rows = parsed.rows;
      state.hadAnnotationColumns = parsed.hadAnnotationColumns;
      state.fileName = basename(ref) || originalName;
      return {
        ok: true,
        csvPath: ref,
        rowCount: state.rows.length,
        hadAnnotationColumns: state.hadAnnotationColumns,
        fileName: state.fileName,
      };
    } catch (err) {
      reply.code(400);
      return { error: (err as Error).message };
    }
  });

  app.get("/api/failure-modes", async () => {
    const tags = await failureModes.getTags(storage);
    return { tags };
  });

  app.post<{ Body: { tag: string } }>("/api/failure-modes", async (req, reply) => {
    try {
      const result = await failureModes.addTag(storage, req.body?.tag ?? "");
      return { ok: true, added: result.added, tag: result.tag, tags: result.tags };
    } catch (err) {
      reply.code(400);
      return { error: (err as Error).message };
    }
  });

  app.delete<{ Params: { tag: string } }>("/api/failure-modes/:tag", async (req) => {
    const result = await failureModes.removeTag(storage, req.params.tag);
    return { ok: true, removed: result.removed, tag: result.tag, tags: result.tags };
  });

  app.put<{ Body: { tags: string[] } }>("/api/failure-modes/reorder", async (req, reply) => {
    try {
      const result = await failureModes.reorderTags(storage, req.body?.tags ?? []);
      return { ok: true, tags: result.tags };
    } catch (err) {
      reply.code(400);
      return { error: (err as Error).message };
    }
  });

  app.get("/api/conversations", async () => state.rows.map((r, i) => toSummary(r, i)));

  app.get<{ Params: { index: string } }>("/api/conversations/:index", async (req, reply) => {
    const idx = parseIndex(req.params.index);
    if (idx === null) {
      reply.code(404);
      return { error: "Not found" };
    }
    return { row_index: idx, ...state.rows[idx] };
  });

  app.put<{ Params: { index: string }; Body: AnnotationUpdate }>(
    "/api/conversations/:index/annotation",
    async (req, reply) => {
      const idx = parseIndex(req.params.index);
      if (idx === null) {
        reply.code(404);
        return { error: "Not found" };
      }
      const row = state.rows[idx];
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
        await saveCsv(storage, state.rows);
        return { ok: true, row: { row_index: idx, ...row } };
      } catch (err) {
        req.log.error(err);
        reply.code(500);
        return { error: (err as Error).message };
      }
    },
  );

  return app;
}
