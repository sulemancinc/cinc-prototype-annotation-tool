import type { AnnotationUpdate, ConversationRow, ConversationSummary } from "./types";

export async function fetchConversations(): Promise<ConversationSummary[]> {
  const res = await fetch("/api/conversations");
  if (!res.ok) throw new Error(`GET /api/conversations failed: ${res.status}`);
  return res.json();
}

export async function fetchConversation(index: number): Promise<ConversationRow> {
  const res = await fetch(`/api/conversations/${index}`);
  if (!res.ok) throw new Error(`GET /api/conversations/${index} failed: ${res.status}`);
  return res.json();
}

export async function saveAnnotation(
  index: number,
  update: AnnotationUpdate,
): Promise<{ ok: boolean; row: ConversationRow }> {
  const res = await fetch(`/api/conversations/${index}/annotation`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(update),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Save failed: ${res.status} ${text}`);
  }
  return res.json();
}

export async function fetchFailureModes(): Promise<string[]> {
  const res = await fetch("/api/failure-modes");
  if (!res.ok) throw new Error(`GET /api/failure-modes failed: ${res.status}`);
  const body = await res.json();
  return body.tags;
}

export async function addFailureMode(tag: string): Promise<string[]> {
  const res = await fetch("/api/failure-modes", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ tag }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(body.error ?? `POST failed: ${res.status}`);
  return body.tags;
}

export async function removeFailureMode(tag: string): Promise<string[]> {
  const res = await fetch(`/api/failure-modes/${encodeURIComponent(tag)}`, {
    method: "DELETE",
  });
  if (!res.ok) throw new Error(`DELETE failed: ${res.status}`);
  const body = await res.json();
  return body.tags;
}

export async function reorderFailureModes(newOrder: string[]): Promise<string[]> {
  const res = await fetch("/api/failure-modes/reorder", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ tags: newOrder }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(body.error ?? `Reorder failed: ${res.status}`);
  return body.tags;
}

export interface CsvStatus {
  csvPath: string;
  rowCount: number;
  hadAnnotationColumns: boolean;
  fileName: string;
}

export async function fetchCsvStatus(): Promise<CsvStatus> {
  const res = await fetch("/api/csv/status");
  if (!res.ok) throw new Error(`GET /api/csv/status failed: ${res.status}`);
  return res.json();
}

export async function uploadCsv(file: File): Promise<CsvStatus> {
  const form = new FormData();
  form.append("file", file, file.name);
  const res = await fetch("/api/csv", { method: "POST", body: form });
  const body = await res.json();
  if (!res.ok) throw new Error(body.error ?? `Upload failed: ${res.status}`);
  return body as CsvStatus;
}
