import { useMemo } from "react";
import { diffLines, diffWordsWithSpace } from "diff";

type Row =
  | { kind: "context"; text: string }
  | { kind: "del"; text: string; wordParts?: WordPart[] }
  | { kind: "add"; text: string; wordParts?: WordPart[] };

interface WordPart {
  value: string;
  emphasized: boolean;
}

function buildRows(before: string, after: string): Row[] {
  const lineChanges = diffLines(before, after);
  const rows: Row[] = [];

  for (let i = 0; i < lineChanges.length; i++) {
    const part = lineChanges[i];
    const next = lineChanges[i + 1];

    // Pair a removal immediately followed by an addition to get intra-line word emphasis
    if (part.removed && next?.added) {
      const delLines = splitLines(part.value);
      const addLines = splitLines(next.value);
      const pairs = Math.min(delLines.length, addLines.length);

      for (let k = 0; k < pairs; k++) {
        const wordDiff = diffWordsWithSpace(delLines[k], addLines[k]);
        rows.push({
          kind: "del",
          text: delLines[k],
          wordParts: wordDiff
            .filter((w) => !w.added)
            .map((w) => ({ value: w.value, emphasized: !!w.removed })),
        });
        rows.push({
          kind: "add",
          text: addLines[k],
          wordParts: wordDiff
            .filter((w) => !w.removed)
            .map((w) => ({ value: w.value, emphasized: !!w.added })),
        });
      }
      for (let k = pairs; k < delLines.length; k++) rows.push({ kind: "del", text: delLines[k] });
      for (let k = pairs; k < addLines.length; k++) rows.push({ kind: "add", text: addLines[k] });

      i++; // consumed next
      continue;
    }

    const lines = splitLines(part.value);
    if (part.removed) {
      for (const t of lines) rows.push({ kind: "del", text: t });
    } else if (part.added) {
      for (const t of lines) rows.push({ kind: "add", text: t });
    } else {
      for (const t of lines) rows.push({ kind: "context", text: t });
    }
  }

  return rows;
}

// diffLines chunks include trailing newlines; split into individual lines
// while dropping a purely-empty final element caused by a trailing newline.
function splitLines(chunk: string): string[] {
  const parts = chunk.split("\n");
  if (parts.length > 1 && parts[parts.length - 1] === "") parts.pop();
  return parts;
}

export function DiffView({ before, after }: { before: string; after: string }) {
  const rows = useMemo(() => buildRows(before, after), [before, after]);

  const added = rows.filter((r) => r.kind === "add").length;
  const removed = rows.filter((r) => r.kind === "del").length;

  return (
    <div className="overflow-hidden rounded-md border border-[var(--color-diff-border)]">
      <div className="flex items-center justify-between border-b border-[var(--color-diff-border)] bg-[var(--color-diff-header-bg)] px-3 py-1.5 font-mono text-[11px] text-[var(--color-text-muted)]">
        <span>AI draft → Sent</span>
        <span>
          <span className="text-[var(--color-diff-added-fg)]">+{added}</span>{" "}
          <span className="text-[var(--color-diff-removed-fg)]">−{removed}</span>
        </span>
      </div>
      <div className="scrollbar-thin max-h-[60vh] overflow-auto bg-[var(--color-diff-bg)]">
        <table className="w-full border-collapse font-mono text-[12.5px] leading-[1.55]">
          <tbody>
            {rows.map((r, i) => (
              <DiffRow key={i} row={r} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function DiffRow({ row }: { row: Row }) {
  const rowClass =
    row.kind === "add"
      ? "bg-[var(--color-diff-added-bg)]"
      : row.kind === "del"
      ? "bg-[var(--color-diff-removed-bg)]"
      : "";
  const gutterClass =
    row.kind === "add"
      ? "text-[var(--color-diff-added-fg)] bg-[var(--color-diff-added-gutter)]"
      : row.kind === "del"
      ? "text-[var(--color-diff-removed-fg)] bg-[var(--color-diff-removed-gutter)]"
      : "text-[var(--color-text-muted)] bg-[var(--color-diff-context-gutter)]";
  const sign = row.kind === "add" ? "+" : row.kind === "del" ? "−" : " ";

  return (
    <tr className={rowClass}>
      <td
        className={`select-none border-r border-[var(--color-diff-border)] px-2 text-center align-top ${gutterClass}`}
        style={{ width: 24, minWidth: 24 }}
      >
        {sign}
      </td>
      <td className="whitespace-pre-wrap break-words px-3 py-0.5 align-top">
        {row.kind !== "context" && row.wordParts ? (
          <InlineWords parts={row.wordParts} kind={row.kind} />
        ) : (
          row.text || " "
        )}
      </td>
    </tr>
  );
}

function InlineWords({ parts, kind }: { parts: WordPart[]; kind: Row["kind"] }) {
  return (
    <>
      {parts.map((p, i) => {
        if (!p.emphasized) return <span key={i}>{p.value}</span>;
        const cls =
          kind === "add"
            ? "bg-[var(--color-diff-added-emph)]"
            : "bg-[var(--color-diff-removed-emph)]";
        return (
          <span key={i} className={`${cls} rounded-sm`}>
            {p.value}
          </span>
        );
      })}
    </>
  );
}
