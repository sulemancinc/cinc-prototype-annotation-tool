import type { ConversationSummary } from "../types";
import type { CsvStatus } from "../api";

interface Props {
  all: ConversationSummary[];
  visible: ConversationSummary[];
  csvStatus: CsvStatus | null;
  onShowShortcuts: () => void;
  onLoadCsv: () => void;
}

export function Header({ all, visible, csvStatus, onShowShortcuts, onLoadCsv }: Props) {
  const sent = visible.filter((r) => r.draft_status === "Sent").length;
  const discarded = visible.filter((r) => r.draft_status === "Discarded").length;
  const edited = visible.filter((r) => r.is_draft_edited === "true").length;
  const annotated = all.filter(
    (r) => r.annotation_status === "reviewed" || r.annotation_status === "flagged",
  ).length;

  return (
    <header className="flex items-center gap-6 border-b border-[var(--color-border)] bg-[var(--color-green-black)] px-6 py-3 text-white">
      <div>
        <div className="text-[11px] font-semibold uppercase tracking-widest text-[var(--color-electric-green)]">
          CINC
        </div>
        <div className="text-base font-semibold">Annotation Tool</div>
      </div>

      <div className="flex items-center gap-4 text-xs">
        <Stat label="Showing" value={visible.length.toLocaleString()} />
        <Stat label="Sent" value={sent.toLocaleString()} />
        <Stat label="Discarded" value={discarded.toLocaleString()} />
        <Stat label="Edited" value={edited.toLocaleString()} />
        <div className="flex flex-col">
          <span className="text-[10px] uppercase tracking-wider text-white/60">Annotated</span>
          <span className="font-mono text-sm font-semibold text-[var(--color-electric-green)]">
            {annotated.toLocaleString()} / {all.length.toLocaleString()}
          </span>
        </div>
      </div>

      <div className="ml-auto flex items-center gap-2">
        {csvStatus && (
          <div
            className="hidden max-w-[280px] flex-col items-end text-right md:flex"
            title={csvStatus.csvPath}
          >
            <span className="text-[10px] uppercase tracking-wider text-white/60">CSV</span>
            <span className="max-w-full truncate font-mono text-[11px] font-semibold text-white/90">
              {csvStatus.fileName}
            </span>
          </div>
        )}
        <a
          href="/api/csv/download"
          className="rounded-full border border-white/20 px-3 py-1 text-xs font-semibold text-white hover:bg-white/10"
          title={csvStatus ? `Download ${csvStatus.fileName}` : "Download current CSV"}
        >
          Download CSV
        </a>
        <button
          type="button"
          onClick={onLoadCsv}
          className="rounded-full border border-white/20 px-3 py-1 text-xs font-semibold text-white hover:bg-white/10"
        >
          Load CSV
        </button>
        <button
          type="button"
          onClick={onShowShortcuts}
          className="rounded-full border border-white/20 px-3 py-1 text-xs font-semibold text-white hover:bg-white/10"
        >
          Shortcuts <kbd className="ml-1">?</kbd>
        </button>
      </div>
    </header>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col">
      <span className="text-[10px] uppercase tracking-wider text-white/60">{label}</span>
      <span className="font-mono text-sm font-semibold text-white">{value}</span>
    </div>
  );
}
