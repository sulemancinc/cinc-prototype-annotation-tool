import { readFileSync, copyFileSync, unlinkSync, existsSync, readdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import Papa from "papaparse";
import { loadCsv, saveCsv } from "./csv.js";
import { createFsStorage, resetBackupFlagForTests } from "./storage/fs-storage.js";
import { ALL_COLUMNS, ORIGINAL_COLUMNS } from "./types.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const DEFAULT_CSV = resolve(
  HERE,
  "../../..",
  "_SELECT_conv_conversation_id_AS_conversation_id_inbound_received_202607091253_plaintext (1).csv",
);
const src = process.argv[2] ? resolve(process.argv[2]) : DEFAULT_CSV;

const tmp = resolve(src + `.roundtrip-test-${process.pid}.csv`);
copyFileSync(src, tmp);

function cleanup() {
  const backups = [tmp, ...findBackups(tmp)];
  for (const p of backups) if (existsSync(p)) unlinkSync(p);
}

function findBackups(path: string): string[] {
  const dir = resolve(path, "..");
  const base = path.split("/").pop()!;
  return readdirSync(dir)
    .filter((f: string) => f.startsWith(`${base}.backup-`))
    .map((f: string) => resolve(dir, f));
}

let failed = 0;
function assert(cond: boolean, msg: string) {
  if (!cond) {
    console.error(`FAIL: ${msg}`);
    failed++;
  } else {
    console.log(`OK  : ${msg}`);
  }
}

async function main() {
  try {
    resetBackupFlagForTests();
    const storage = createFsStorage({
      csvPath: tmp,
      failureModesPath: resolve(HERE, "..", "data", "failure-modes.json"),
    });

    const original = readFileSync(tmp, "utf8");
    const parsedOriginal = Papa.parse<Record<string, string>>(original, { header: true });
    const originalRowCount = parsedOriginal.data.filter((r) => r.conversation_id).length;

    const loaded = await loadCsv(storage);
    assert(loaded.rows.length === originalRowCount, `row count preserved: ${loaded.rows.length}`);

    const targetIdx = 0;
    const target = loaded.rows[targetIdx];
    const untouchedIdx = Math.min(500, loaded.rows.length - 1);
    const untouchedBefore = { ...loaded.rows[untouchedIdx] };

    target.annotation_failure_modes = "wrong-tone;too-verbose";
    target.annotation_notes = 'Test note with "quotes" and, commas\nand newline';
    target.annotation_severity = "medium";
    target.annotation_status = "reviewed";
    target.annotated_at = "2026-07-13T00:00:00.000Z";

    await saveCsv(storage, loaded.rows);

    const reloaded = await loadCsv(storage);
    assert(reloaded.rows.length === originalRowCount, `row count after save: ${reloaded.rows.length}`);

    const reloadedTarget = reloaded.rows[targetIdx];
    assert(
      reloadedTarget.annotation_failure_modes === "wrong-tone;too-verbose",
      "failure_modes round-tripped",
    );
    assert(
      reloadedTarget.annotation_notes === 'Test note with "quotes" and, commas\nand newline',
      "notes with quotes/commas/newlines round-tripped",
    );
    assert(reloadedTarget.annotation_severity === "medium", "severity round-tripped");
    assert(reloadedTarget.annotation_status === "reviewed", "status round-tripped");

    const reloadedUntouched = reloaded.rows[untouchedIdx];
    let untouchedStable = true;
    for (const col of ORIGINAL_COLUMNS) {
      if (reloadedUntouched[col] !== untouchedBefore[col]) {
        console.error(`  untouched row diverged in column "${col}"`);
        console.error(`    before: ${JSON.stringify(untouchedBefore[col]).slice(0, 200)}`);
        console.error(`    after:  ${JSON.stringify(reloadedUntouched[col]).slice(0, 200)}`);
        untouchedStable = false;
      }
    }
    assert(untouchedStable, `untouched row (idx ${untouchedIdx}) is byte-stable across original columns`);

    const reparsed = Papa.parse<Record<string, string>>(readFileSync(tmp, "utf8"), { header: true });
    const cols = reparsed.meta.fields ?? [];
    const columnSetOk =
      ALL_COLUMNS.every((c) => cols.includes(c)) && cols.length === ALL_COLUMNS.length;
    assert(columnSetOk, `column set matches expected (${cols.join(", ")})`);

    const outputText = readFileSync(tmp, "utf8");
    assert(outputText.includes("\r\n"), "output uses CRLF line endings");
  } finally {
    cleanup();
  }

  if (failed > 0) {
    console.error(`\n${failed} check(s) failed`);
    process.exit(1);
  }
  console.log("\nAll round-trip checks passed.");
}

main().catch((err) => {
  console.error(err);
  cleanup();
  process.exit(1);
});
