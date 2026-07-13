import { useRef, useState } from "react";
import { fetchCsvStatus, uploadCsv, type CsvStatus } from "../api";

interface Props {
  onClose: () => void;
  onLoaded: (status: CsvStatus) => void;
  initialStatus: CsvStatus | null;
}

export function UploadCsvModal({ onClose, onLoaded, initialStatus }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [current, setCurrent] = useState<CsvStatus | null>(initialStatus);

  const doUpload = async () => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const status = await uploadCsv(file);
      const fresh = await fetchCsvStatus();
      setCurrent(fresh);
      onLoaded(status);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const onFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const f = files[0];
    if (!/\.csv$/i.test(f.name)) {
      setError("Only .csv files are accepted");
      return;
    }
    setError(null);
    setFile(f);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-lg bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-center justify-between border-b border-[var(--color-border)] px-5 py-3">
          <h2 className="text-sm font-semibold">Load a new CSV</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-[var(--color-border-strong)] px-2 py-0.5 text-xs hover:bg-[var(--color-light-gray)]"
          >
            Close
          </button>
        </header>

        <div className="space-y-4 p-5">
          {current && (
            <div className="rounded-md border border-[var(--color-border)] bg-[var(--color-light-gray)] px-3 py-2 text-xs">
              <div className="mb-0.5 font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                Currently loaded
              </div>
              <div className="font-mono text-[12px]">{current.fileName}</div>
              <div className="text-[11px] text-[var(--color-text-muted)]">
                {current.rowCount.toLocaleString()} rows ·{" "}
                {current.hadAnnotationColumns
                  ? "annotation columns present"
                  : "annotation columns will be added on first save"}
              </div>
            </div>
          )}

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              onFiles(e.dataTransfer.files);
            }}
            className={`flex flex-col items-center justify-center rounded-lg border-2 border-dashed px-4 py-8 text-center transition ${
              dragOver
                ? "border-[var(--color-cinc-green)] bg-[var(--color-cinc-green)]/5"
                : "border-[var(--color-border-strong)] bg-white"
            }`}
          >
            <div className="text-sm text-[var(--color-text)]">
              Drag a CSV file here, or{" "}
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="font-semibold text-[var(--color-cinc-green)] underline underline-offset-2"
              >
                choose a file
              </button>
              .
            </div>
            <input
              ref={inputRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => onFiles(e.target.files)}
            />
            {file && (
              <div className="mt-3 text-xs text-[var(--color-text-muted)]">
                Ready to load: <span className="font-mono">{file.name}</span>{" "}
                <span>({(file.size / 1024).toFixed(1)} KB)</span>
              </div>
            )}
          </div>

          <p className="text-xs text-[var(--color-text-muted)]">
            The file is saved to <span className="font-mono">server/data/csvs/</span> and becomes
            the active corpus. If the CSV lacks the five annotation columns
            (<span className="font-mono">annotation_failure_modes</span>,{" "}
            <span className="font-mono">annotation_notes</span>,{" "}
            <span className="font-mono">annotation_severity</span>,{" "}
            <span className="font-mono">annotation_status</span>,{" "}
            <span className="font-mono">annotated_at</span>), they'll be added on the first save.
          </p>

          {error && (
            <div className="rounded-md border border-[var(--color-status-flagged-fg)]/40 bg-[var(--color-status-flagged-bg)] px-3 py-2 text-sm text-[var(--color-status-flagged-fg)]">
              {error}
            </div>
          )}
        </div>

        <footer className="flex items-center justify-end gap-2 border-t border-[var(--color-border)] bg-[var(--color-light-gray)] px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-[var(--color-border-strong)] bg-white px-4 py-1.5 text-sm font-medium hover:bg-[var(--color-light-gray)]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={doUpload}
            disabled={!file || busy}
            className={`rounded-full px-5 py-2 text-sm font-semibold text-white shadow-sm transition ${
              !file || busy
                ? "cursor-not-allowed bg-[var(--color-cinc-green)]/50"
                : "bg-[var(--color-cinc-green)] hover:bg-[var(--color-cinc-green-hover)]"
            }`}
          >
            {busy ? "Loading…" : "Load"}
          </button>
        </footer>
      </div>
    </div>
  );
}
