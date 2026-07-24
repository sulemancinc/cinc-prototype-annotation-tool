import { resolve, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { existsSync } from "node:fs";
import { createApp } from "./app.js";
import { getStorage } from "./storage/index.js";

const HERE = dirname(fileURLToPath(import.meta.url));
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

const csvPath = resolveCsvPath();
const failureModesPath = process.env.TAGS_PATH ?? join(HERE, "..", "data", "failure-modes.json");
const uploadDir = process.env.CSV_UPLOAD_DIR ?? join(HERE, "..", "data", "csvs");

const backend = process.env.STORAGE_BACKEND?.toLowerCase() ?? (process.env.BLOB_READ_WRITE_TOKEN ? "blob" : "fs");
if (backend === "fs" && !existsSync(csvPath)) {
  console.error(`[server] CSV not found at: ${csvPath}`);
  console.error(`[server] Pass a path via CSV_PATH env or as first CLI arg.`);
  process.exit(1);
}

const storage = getStorage({ csvPath, failureModesPath, uploadDir });
console.log(`[server] Storage: ${storage.describe()}`);

const app = await createApp(storage);

const port = Number(process.env.PORT ?? 5174);
app
  .listen({ port, host: "127.0.0.1" })
  .then(() => console.log(`[server] Listening on http://127.0.0.1:${port}`))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
