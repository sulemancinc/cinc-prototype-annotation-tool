import { readFileSync, writeFileSync, existsSync, mkdirSync, renameSync } from "node:fs";
import { dirname, join, basename } from "node:path";

const DEFAULTS = [
  "no-info-punt",
  "should-not-have-drafted",
  "too-verbose",
  "wrong-persona",
  "wrong-recipient",
  "template-placeholder",
  "missed-intent",
  "wrong-channel-deflection",
  "missing-signature",
  "hallucinated-fact",
];

export interface Store {
  path: string;
  tags: string[];
}

export function normalizeTag(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, "-");
}

function readOrInit(path: string): string[] {
  if (!existsSync(path)) {
    mkdirSync(dirname(path), { recursive: true });
    atomicWrite(path, DEFAULTS);
    return DEFAULTS.slice();
  }
  const raw = readFileSync(path, "utf8");
  const parsed = JSON.parse(raw);
  if (!Array.isArray(parsed)) throw new Error(`${path}: expected JSON array of strings`);
  const cleaned = parsed
    .map((t) => (typeof t === "string" ? normalizeTag(t) : ""))
    .filter(Boolean);
  return dedupe(cleaned);
}

function dedupe(arr: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const t of arr) {
    if (!seen.has(t)) {
      seen.add(t);
      out.push(t);
    }
  }
  return out;
}

function atomicWrite(path: string, tags: string[]): void {
  const tmp = join(dirname(path), `.${basename(path)}.tmp-${process.pid}-${Date.now()}`);
  writeFileSync(tmp, JSON.stringify(tags, null, 2) + "\n", "utf8");
  renameSync(tmp, path);
}

export function load(path: string): Store {
  return { path, tags: readOrInit(path) };
}

export function addTag(store: Store, raw: string): { added: boolean; tag: string } {
  const tag = normalizeTag(raw);
  if (!tag) throw new Error("Empty tag");
  if (!/^[a-z0-9][a-z0-9-]*$/.test(tag)) {
    throw new Error("Tag must be lowercase letters, digits, and hyphens");
  }
  if (store.tags.includes(tag)) return { added: false, tag };
  store.tags.push(tag);
  atomicWrite(store.path, store.tags);
  return { added: true, tag };
}

export function removeTag(store: Store, raw: string): { removed: boolean; tag: string } {
  const tag = normalizeTag(raw);
  const before = store.tags.length;
  store.tags = store.tags.filter((t) => t !== tag);
  if (store.tags.length === before) return { removed: false, tag };
  atomicWrite(store.path, store.tags);
  return { removed: true, tag };
}

export function reorderTags(store: Store, proposed: string[]): { tags: string[] } {
  if (!Array.isArray(proposed)) throw new Error("Expected an array of tags");
  const cleaned = proposed.map((t) => normalizeTag(String(t))).filter(Boolean);
  if (cleaned.length !== store.tags.length) {
    throw new Error("Reorder must include exactly the current tags");
  }
  const current = new Set(store.tags);
  const seen = new Set<string>();
  for (const t of cleaned) {
    if (!current.has(t)) throw new Error(`Unknown tag: ${t}`);
    if (seen.has(t)) throw new Error(`Duplicate tag: ${t}`);
    seen.add(t);
  }
  store.tags = cleaned;
  atomicWrite(store.path, store.tags);
  return { tags: store.tags };
}
