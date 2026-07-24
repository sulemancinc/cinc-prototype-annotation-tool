import type { Storage } from "./storage/index.js";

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

export function normalizeTag(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, "-");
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

let cache: string[] | null = null;

export function resetCacheForTests() {
  cache = null;
}

export async function getTags(storage: Storage): Promise<string[]> {
  if (cache) return cache;
  const stored = await storage.readFailureModes();
  if (stored && stored.length > 0) {
    cache = dedupe(stored.map((t) => normalizeTag(t)).filter(Boolean));
  } else {
    cache = DEFAULTS.slice();
    await storage.writeFailureModes(cache);
  }
  return cache;
}

export async function addTag(
  storage: Storage,
  raw: string,
): Promise<{ tags: string[]; added: boolean; tag: string }> {
  const tag = normalizeTag(raw);
  if (!tag) throw new Error("Empty tag");
  if (!/^[a-z0-9][a-z0-9-]*$/.test(tag)) {
    throw new Error("Tag must be lowercase letters, digits, and hyphens");
  }
  const tags = await getTags(storage);
  if (tags.includes(tag)) return { tags, added: false, tag };
  tags.push(tag);
  await storage.writeFailureModes(tags);
  return { tags, added: true, tag };
}

export async function removeTag(
  storage: Storage,
  raw: string,
): Promise<{ tags: string[]; removed: boolean; tag: string }> {
  const tag = normalizeTag(raw);
  const tags = await getTags(storage);
  const before = tags.length;
  const next = tags.filter((t) => t !== tag);
  if (next.length === before) return { tags, removed: false, tag };
  cache = next;
  await storage.writeFailureModes(next);
  return { tags: next, removed: true, tag };
}

export async function reorderTags(
  storage: Storage,
  proposed: string[],
): Promise<{ tags: string[] }> {
  if (!Array.isArray(proposed)) throw new Error("Expected an array of tags");
  const tags = await getTags(storage);
  const cleaned = proposed.map((t) => normalizeTag(String(t))).filter(Boolean);
  if (cleaned.length !== tags.length) {
    throw new Error("Reorder must include exactly the current tags");
  }
  const current = new Set(tags);
  const seen = new Set<string>();
  for (const t of cleaned) {
    if (!current.has(t)) throw new Error(`Unknown tag: ${t}`);
    if (seen.has(t)) throw new Error(`Duplicate tag: ${t}`);
    seen.add(t);
  }
  cache = cleaned;
  await storage.writeFailureModes(cleaned);
  return { tags: cleaned };
}
