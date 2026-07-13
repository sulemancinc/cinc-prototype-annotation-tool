# CINC Annotation Tool (prototype)

Local review tool for CINC AI email drafts. Loads a CSV export of 1,000 conversations, lets a reviewer diff the AI draft against what was actually sent, and writes annotation columns back into the same CSV.

> Prototype scaffold — not built via `designops:new-prototype` because that skill isn't installed on this machine. `@cinc-systems/ui` is likewise not wired in; palette / typography / pill-button conventions are applied via inline Tailwind + CSS custom properties per the CINC brand guidelines. Swap in library components once auth to the internal registry is available.

## Run

Requires Node 20+ and pnpm.

```bash
pnpm install
pnpm run dev
```

- Client: <http://localhost:5173>
- Server: <http://127.0.0.1:5174>

The server auto-loads the CSV at
`../<...>_plaintext (1).csv` (one level above this repo). Override with:

```bash
CSV_PATH=/absolute/path.csv pnpm --filter server dev
# or
pnpm --filter server dev -- /absolute/path.csv
```

## Round-trip test

Verifies that saving an annotation preserves row count, column set, quoting, and the byte-content of untouched rows across the ~1,000-row file:

```bash
pnpm run verify-csv
```

## How the CSV is mutated

- On the **first save of each server session**, the original CSV is copied to
  `<original>.backup-<UTC-timestamp>.csv` in the same directory. Subsequent saves
  in the same session don't create additional backups.
- Every save writes the full CSV back to the original path via `write-to-temp +
  rename` (atomic on POSIX). CRLF line endings and column order are preserved.
- Five annotation columns are added (or reused if already present):
  `annotation_failure_modes`, `annotation_notes`, `annotation_severity`,
  `annotation_status`, `annotated_at`.
- `annotation_failure_modes` is semicolon-delimited.

Backup files live next to the source CSV — they are never deleted automatically.
Move or archive them when you're confident in your work.

## Keyboard shortcuts

| Key           | Action                                    |
|---------------|-------------------------------------------|
| `j` / `↓`     | Next conversation                         |
| `k` / `↑`     | Previous conversation                     |
| `d`           | Toggle word-level diff                    |
| `⌘/Ctrl + ↵`  | Save annotation and jump to next unreviewed |
| `1`–`9`       | Toggle the *n*th failure-mode tag         |
| `?`           | Show shortcut help                        |
| `Esc`         | Close shortcut help                       |

Shortcuts are disabled while typing in an input, textarea, or select — except
for `⌘/Ctrl + Enter`, which saves from anywhere.

## URL selection

Deep-link a specific row: `http://localhost:5173/?id=<conversation_id>`.

## Architecture

```
server/    Fastify + papaparse. Loads CSV into memory on boot.
client/    Vite + React + TS + Tailwind v4. Talks to server via /api/*.
```

The Vite dev server proxies `/api/*` to `127.0.0.1:5174`.

## API

- `GET  /api/health` — sanity check
- `GET  /api/conversations` — summary list (id, timestamp, badges, preview)
- `GET  /api/conversations/:id` — full row
- `PUT  /api/conversations/:id/annotation` — update annotation, persist,
  return updated row

## Failure-mode taxonomy (starter set)

`hallucinated-fact`, `missing-context`, `wrong-tone`, `too-verbose`,
`too-terse`, `missed-question`, `wrong-recipient-handling`, `policy-error`,
`formatting`, `should-not-have-drafted`, `other`

Ad-hoc tags can be added inline; they persist for the rest of the session and
appear in the failure-mode filter.

## Known caveats

- Not wired to `@cinc-systems/ui` — this is a functional annotation tool with
  brand-aligned palette / Montserrat / pill CTAs, not the literal design
  system. Retro-fit component library usage once the private registry is
  reachable.
- No auth — this is intentional. Runs on `127.0.0.1` only.
- Save is per-annotation; every save rewrites the whole file. Fine for 1,000
  rows; would need buffering for 10,000+.
