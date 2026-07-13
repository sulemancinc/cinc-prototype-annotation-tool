import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  addFailureMode,
  fetchConversation,
  fetchConversations,
  fetchCsvStatus,
  fetchFailureModes,
  removeFailureMode,
  reorderFailureModes,
  saveAnnotation,
  type CsvStatus,
} from "./api";
import type { ConversationRow, ConversationSummary } from "./types";
import { Header } from "./components/Header";
import { Filters, INITIAL_FILTERS, type FilterState } from "./components/Filters";
import { ConversationList } from "./components/ConversationList";
import { ConversationDetail } from "./components/ConversationDetail";
import { AnnotationPanel } from "./components/AnnotationPanel";
import { ShortcutsHelp } from "./components/ShortcutsHelp";
import { UploadCsvModal } from "./components/UploadCsvModal";

function useDebounced<T>(value: T, ms: number) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export default function App() {
  const [summaries, setSummaries] = useState<ConversationSummary[]>([]);
  const [filters, setFilters] = useState<FilterState>(INITIAL_FILTERS);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [detail, setDetail] = useState<ConversationRow | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [showDiff, setShowDiff] = useState(false);
  const [tags, setTags] = useState<string[]>([]);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showUpload, setShowUpload] = useState(false);
  const [csvStatus, setCsvStatus] = useState<CsvStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);

  const saveHandleRef = useRef<null | (() => Promise<void>)>(null);
  const toggleTagHandleRef = useRef<null | ((i: number) => void)>(null);
  const debouncedSearch = useDebounced(filters.search, 180);

  // Load list + taxonomy + CSV status on mount
  useEffect(() => {
    let alive = true;
    Promise.all([fetchConversations(), fetchFailureModes(), fetchCsvStatus()])
      .then(([list, taxonomy, status]) => {
        if (!alive) return;
        setSummaries(list);
        setTags(taxonomy);
        setCsvStatus(status);

        if (list.length > 0 && selectedIndex === null) {
          const params = new URLSearchParams(window.location.search);
          const rawIdx = params.get("index");
          const rawId = params.get("id");
          let initial = list[0].row_index;
          if (rawIdx !== null) {
            const n = Number(rawIdx);
            if (Number.isInteger(n) && list.some((r) => r.row_index === n)) initial = n;
          } else if (rawId) {
            const hit = list.find((r) => r.conversation_id === rawId);
            if (hit) initial = hit.row_index;
          }
          setSelectedIndex(initial);
        }
      })
      .catch((e) => setError((e as Error).message));
    return () => {
      alive = false;
    };
  }, []);

  const handleCsvLoaded = useCallback(async (status: CsvStatus) => {
    setCsvStatus(status);
    // The server has swapped its in-memory corpus. Reset selection + detail
    // and re-fetch the summary list against the new file.
    setSelectedIndex(null);
    setDetail(null);
    setDirty(false);
    try {
      const list = await fetchConversations();
      setSummaries(list);
      if (list.length > 0) setSelectedIndex(list[0].row_index);
      setShowUpload(false);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  const handleAddTag = useCallback(async (tag: string) => {
    const updated = await addFailureMode(tag);
    setTags(updated);
  }, []);

  const handleRemoveTag = useCallback(async (tag: string) => {
    const updated = await removeFailureMode(tag);
    setTags(updated);
  }, []);

  const handleReorderTags = useCallback(
    async (newOrder: string[]) => {
      const prev = tags;
      setTags(newOrder);
      try {
        const updated = await reorderFailureModes(newOrder);
        setTags(updated);
      } catch (e) {
        setTags(prev);
        setError((e as Error).message);
      }
    },
    [tags],
  );

  // Load detail when selection changes
  useEffect(() => {
    if (selectedIndex === null) {
      setDetail(null);
      return;
    }
    let alive = true;
    setDetailLoading(true);
    fetchConversation(selectedIndex)
      .then((row) => {
        if (!alive) return;
        setDetail(row);
        setShowDiff(row.is_draft_edited === "true");
      })
      .catch((e) => alive && setError((e as Error).message))
      .finally(() => alive && setDetailLoading(false));
    return () => {
      alive = false;
    };
  }, [selectedIndex]);

  // Unsaved-changes guard
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (dirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  const filtered = useMemo(() => {
    let out = summaries.slice();
    const q = debouncedSearch.trim().toLowerCase();
    if (q) {
      out = out.filter((r) => r.preview.toLowerCase().includes(q));
    }
    if (filters.draftStatus !== "all") {
      out = out.filter((r) => r.draft_status === filters.draftStatus);
    }
    if (filters.edited === "edited") out = out.filter((r) => r.is_draft_edited === "true");
    if (filters.edited === "unedited") out = out.filter((r) => r.is_draft_edited !== "true");
    if (filters.annotationStatus !== "all") {
      out = out.filter((r) => (r.annotation_status || "unreviewed") === filters.annotationStatus);
    }
    if (filters.failureMode) {
      out = out.filter((r) =>
        r.annotation_failure_modes
          .split(";")
          .map((t) => t.trim())
          .includes(filters.failureMode),
      );
    }
    out.sort((a, b) => {
      const av = a.message_received_at || "";
      const bv = b.message_received_at || "";
      if (filters.sort === "newest") return bv.localeCompare(av);
      return av.localeCompare(bv);
    });
    return out;
  }, [summaries, filters, debouncedSearch]);

  useEffect(() => {
    if (selectedIndex === null && filtered.length > 0) {
      setSelectedIndex(filtered[0].row_index);
    }
  }, [filtered, selectedIndex]);

  const promptDirty = useCallback(() => {
    if (!dirty) return true;
    return window.confirm("You have unsaved annotation changes. Discard and continue?");
  }, [dirty]);

  const selectFiltered = useCallback(
    (delta: number) => {
      if (filtered.length === 0) return;
      if (!promptDirty()) return;
      const currentIdx = filtered.findIndex((r) => r.row_index === selectedIndex);
      const nextIdx = Math.max(0, Math.min(filtered.length - 1, currentIdx + delta));
      const nextRow = filtered[nextIdx];
      if (nextRow && nextRow.row_index !== selectedIndex) setSelectedIndex(nextRow.row_index);
    },
    [filtered, selectedIndex, promptDirty],
  );

  const jumpToNextUnreviewed = useCallback(() => {
    if (filtered.length === 0) return;
    const currentIdx = Math.max(0, filtered.findIndex((r) => r.row_index === selectedIndex));
    for (let i = currentIdx + 1; i < filtered.length; i++) {
      const s = filtered[i].annotation_status || "unreviewed";
      if (s === "unreviewed") {
        setSelectedIndex(filtered[i].row_index);
        return;
      }
    }
  }, [filtered, selectedIndex]);

  const handleSave = useCallback(
    async (update: {
      annotation_failure_modes: string;
      annotation_notes: string;
      annotation_severity: string;
      annotation_status: string;
    }) => {
      if (!detail) return;
      const res = await saveAnnotation(detail.row_index, update);
      setDetail(res.row);
      setSummaries((prev) =>
        prev.map((s) =>
          s.row_index === res.row.row_index
            ? {
                ...s,
                annotation_failure_modes: res.row.annotation_failure_modes,
                annotation_severity: res.row.annotation_severity,
                annotation_status: res.row.annotation_status,
                annotated_at: res.row.annotated_at,
              }
            : s,
        ),
      );
      jumpToNextUnreviewed();
    },
    [detail, jumpToNextUnreviewed],
  );

  // Keyboard shortcuts
  useEffect(() => {
    const isTypingTarget = (t: EventTarget | null) => {
      if (!(t instanceof HTMLElement)) return false;
      const tag = t.tagName;
      return tag === "INPUT" || tag === "TEXTAREA" || t.isContentEditable || tag === "SELECT";
    };

    const onKey = async (e: KeyboardEvent) => {
      if (showShortcuts && e.key === "Escape") {
        setShowShortcuts(false);
        return;
      }

      const typing = isTypingTarget(e.target);

      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        e.preventDefault();
        if (saveHandleRef.current) void saveHandleRef.current();
        return;
      }

      if (typing) return;

      switch (e.key) {
        case "?":
          e.preventDefault();
          setShowShortcuts(true);
          break;
        case "j":
        case "ArrowDown":
          e.preventDefault();
          selectFiltered(1);
          break;
        case "k":
        case "ArrowUp":
          e.preventDefault();
          selectFiltered(-1);
          break;
        case "d":
          e.preventDefault();
          setShowDiff((v) => !v);
          break;
        default:
          if (/^[1-9]$/.test(e.key)) {
            e.preventDefault();
            const idx = Number(e.key) - 1;
            toggleTagHandleRef.current?.(idx);
          }
      }
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectFiltered, jumpToNextUnreviewed, showShortcuts]);

  const handleSelect = useCallback(
    (index: number) => {
      if (index === selectedIndex) return;
      if (!promptDirty()) return;
      setSelectedIndex(index);
    },
    [selectedIndex, promptDirty],
  );

  return (
    <div className="flex h-full flex-col bg-[var(--color-surface-muted)]">
      <Header
        all={summaries}
        visible={filtered}
        csvStatus={csvStatus}
        onShowShortcuts={() => setShowShortcuts(true)}
        onLoadCsv={() => {
          if (dirty && !promptDirty()) return;
          setShowUpload(true);
        }}
      />

      {error && (
        <div className="border-b border-[var(--color-status-flagged-fg)]/30 bg-[var(--color-status-flagged-bg)] px-6 py-2 text-sm text-[var(--color-status-flagged-fg)]">
          {error}
        </div>
      )}

      <div className="flex min-h-0 flex-1">
        <aside className="flex w-[380px] min-w-[320px] flex-col border-r border-[var(--color-border)] bg-white">
          <Filters filters={filters} setFilters={setFilters} tags={tags} />
          <div className="min-h-0 flex-1">
            <ConversationList
              items={filtered}
              selectedIndex={selectedIndex}
              onSelect={handleSelect}
            />
          </div>
        </aside>

        <main className="flex min-w-0 flex-1 flex-col bg-[var(--color-surface-muted)]">
          {detailLoading && !detail && (
            <div className="flex flex-1 items-center justify-center text-sm text-[var(--color-text-muted)]">
              Loading…
            </div>
          )}
          {detail && (
            <>
              <div className="min-h-0 flex-1 overflow-hidden">
                <ConversationDetail
                  row={detail}
                  showDiff={showDiff}
                  onToggleDiff={() => setShowDiff((v) => !v)}
                />
              </div>
              <AnnotationPanel
                row={detail}
                tags={tags}
                onSave={handleSave}
                onAddTag={handleAddTag}
                onRemoveTag={handleRemoveTag}
                onReorderTags={handleReorderTags}
                onDirtyChange={setDirty}
                saveHandleRef={saveHandleRef}
                toggleTagHandleRef={toggleTagHandleRef}
              />
            </>
          )}
          {!detail && !detailLoading && (
            <div className="flex flex-1 items-center justify-center text-sm text-[var(--color-text-muted)]">
              Select a conversation from the list.
            </div>
          )}
        </main>
      </div>

      {showShortcuts && <ShortcutsHelp onClose={() => setShowShortcuts(false)} />}
      {showUpload && (
        <UploadCsvModal
          onClose={() => setShowUpload(false)}
          onLoaded={handleCsvLoaded}
          initialStatus={csvStatus}
        />
      )}
    </div>
  );
}
