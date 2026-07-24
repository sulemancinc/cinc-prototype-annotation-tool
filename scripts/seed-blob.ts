/**
 * Upload the current CSV and failure-modes.json to Vercel Blob under the
 * fixed keys the app expects. Run this once (and any time you want to
 * re-seed) after provisioning a Blob store.
 *
 * Usage:
 *   pnpm dlx tsx scripts/seed-blob.ts <path-to-csv> [path-to-failure-modes.json]
 *
 * Requires BLOB_READ_WRITE_TOKEN in the environment (pull it locally with
 * `vercel env pull .env.local`, then export or run via `dotenv`).
 */
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { put } from "@vercel/blob";

const CSV_KEY = "annotations/current.csv";
const TAGS_KEY = "annotations/failure-modes.json";

async function main() {
  const csvArg = process.argv[2];
  if (!csvArg) {
    console.error("Usage: tsx scripts/seed-blob.ts <path-to-csv> [path-to-failure-modes.json]");
    process.exit(1);
  }
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    console.error("BLOB_READ_WRITE_TOKEN is not set. Run `vercel env pull .env.local` and export it.");
    process.exit(1);
  }

  const csvPath = resolve(csvArg);
  if (!existsSync(csvPath)) {
    console.error(`CSV not found: ${csvPath}`);
    process.exit(1);
  }
  const csvText = readFileSync(csvPath, "utf8");
  console.log(`Uploading CSV (${csvText.length} bytes) → ${CSV_KEY}`);
  const csvResult = await put(CSV_KEY, csvText, {
    access: "public",
    contentType: "text/csv; charset=utf-8",
    addRandomSuffix: false,
    allowOverwrite: true,
  });
  console.log(`  → ${csvResult.url}`);

  const tagsArg = process.argv[3];
  if (tagsArg) {
    const tagsPath = resolve(tagsArg);
    if (!existsSync(tagsPath)) {
      console.error(`failure-modes.json not found: ${tagsPath}`);
      process.exit(1);
    }
    const tagsText = readFileSync(tagsPath, "utf8");
    const parsed = JSON.parse(tagsText);
    if (!Array.isArray(parsed)) throw new Error("failure-modes.json must be a JSON array");
    console.log(`Uploading tags (${parsed.length} entries) → ${TAGS_KEY}`);
    const tagsResult = await put(TAGS_KEY, tagsText, {
      access: "public",
      contentType: "application/json; charset=utf-8",
      addRandomSuffix: false,
      allowOverwrite: true,
    });
    console.log(`  → ${tagsResult.url}`);
  } else {
    console.log(`(Skipping tags — none provided. App will seed defaults on first read.)`);
  }

  console.log("Done.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
