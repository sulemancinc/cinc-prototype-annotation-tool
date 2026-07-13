import { useEffect, useMemo, useState } from "react";
import type { AnnotationStatus, ConversationRow, Severity } from "../types";

interface Props {
  row: ConversationRow;
  tags: string[];
  onSave: (update: {
    annotation_failure_modes: string;
    annotation_notes: string;
    annotation_severity: Severity;
    annotation_status: AnnotationStatus;
  }) => Promise<void>;
  onAddTag: (tag: string) => Promise<void>;
  onRemoveTag: (tag: string) => Promise<void>;
  onReorderTags?: (newOrder: string[]) => void;
  onDirtyChange?: (dirty: boolean) => void;
  saveHandleRef?: React.MutableRefObject<null | (() => Promise<void>)>;
  toggleTagHandleRef?: React.MutableRefObject<null | ((index: number) => void)>;
}

function parseModes(s: string): string[] {
  return s
    .split(";")
    .map((x) => x.trim())
    .filter(Boolean);
}

export function AnnotationPanel({
  row,
  tags,
  onSave,
  onAddTag,
  onRemoveTag,
  onReorderTags,
  onDirtyChange,
  saveHandleRef,
  toggleTagHandleRef,
}: Props) {
  const [modes, setModes] = useState<string[]>(parseModes(row.annotation_failure_modes));
  const [notes, setNotes] = useState(row.annotation_notes);
  const [severity, setSeverity] = useState<Severity>((row.annotation_severity as Severity) || "");
  const [status, setStatus] = useState<AnnotationStatus>(
    (row.annotation_status as AnnotationStatus) || "unreviewed",
  );
  const [newTag, setNewTag] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tagError, setTagError] = useState<string | null>(null);
  const [dragTag, setDragTag] = useState<string | null>(null);
  const [overTag, setOverTag] = useState<string | null>(null);

  useEffect(() => {
    setModes(parseModes(row.annotation_failure_modes));
    setNotes(row.annotation_notes);
    setSeverity((row.annotation_severity as Severity) || "");
    setStatus((row.annotation_status as AnnotationStatus) || "unreviewed");
    setNewTag("");
    setSavedFlash(false);
    setError(null);
    setTagError(null);
  }, [row.row_index]);

  const dirty = useMemo(() => {
    const originalModes = parseModes(row.annotation_failure_modes).sort().join(";");
    const currentModes = [...modes].sort().join(";");
    return (
      currentModes !== originalModes ||
      notes !== row.annotation_notes ||
      severity !== (row.annotation_severity || "") ||
      status !== (row.annotation_status || "unreviewed")
    );
  }, [modes, notes, severity, status, row]);

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  // Include tags applied to this row that are no longer in the palette,
  // so the user can still see and uncheck them.
  const orphanTags = useMemo(() => {
    const inPalette = new Set(tags);
    return modes.filter((m) => !inPalette.has(m));
  }, [tags, modes]);

  const toggleTag = (tag: string) => {
    setModes((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
    );
  };

  const addNewTag = async () => {
    const t = newTag.trim();
    if (!t) return;
    setTagError(null);
    try {
      await onAddTag(t);
      const normalized = t.toLowerCase().replace(/\s+/g, "-");
      if (!modes.includes(normalized)) setModes([...modes, normalized]);
      setNewTag("");
    } catch (e) {
      setTagError((e as Error).message);
    }
  };

  const removeTagFromPalette = async (tag: string) => {
    try {
      await onRemoveTag(tag);
    } catch (e) {
      setTagError((e as Error).message);
    }
  };

  const handleDragStart = (tag: string) => (e: React.DragEvent) => {
    setDragTag(tag);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", tag);
  };
  const handleDragOver = (tag: string) => (e: React.DragEvent) => {
    if (!dragTag || dragTag === tag) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (overTag !== tag) setOverTag(tag);
  };
  const handleDragLeave = (tag: string) => () => {
    if (overTag === tag) setOverTag(null);
  };
  const handleDragEnd = () => {
    setDragTag(null);
    setOverTag(null);
  };
  const handleDrop = (targetTag: string) => (e: React.DragEvent) => {
    e.preventDefault();
    const source = dragTag;
    setDragTag(null);
    setOverTag(null);
    if (!source || source === targetTag) return;
    const next = tags.slice();
    const fromIdx = next.indexOf(source);
    const toIdx = next.indexOf(targetTag);
    if (fromIdx < 0 || toIdx < 0) return;
    next.splice(fromIdx, 1);
    next.splice(toIdx, 0, source);
    onReorderTags?.(next);
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await onSave({
        annotation_failure_modes: modes.join(";"),
        annotation_notes: notes,
        annotation_severity: severity,
        annotation_status: status,
      });
      setSavedFlash(true);
      setTimeout(() => setSavedFlash(false), 2000);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  if (saveHandleRef) saveHandleRef.current = save;
  if (toggleTagHandleRef) {
    toggleTagHandleRef.current = (index: number) => {
      const tag = tags[index];
      if (tag) toggleTag(tag);
    };
  }

  return (
    <div className="border-t border-[var(--color-border)] bg-white">
      <div className="scrollbar-thin max-h-[45vh] space-y-4 overflow-y-auto px-6 py-4">
        <div className="flex items-center justify-between">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
            Annotation
          </h3>
          {dirty && (
            <span className="text-[11px] font-semibold text-[var(--color-status-edited-fg)]">
              Unsaved changes
            </span>
          )}
        </div>

        <Field label="Failure modes">
          <div className="flex flex-wrap gap-1.5">
            {tags.map((tag, i) => {
              const active = modes.includes(tag);
              return (
                <TagChip
                  key={tag}
                  tag={tag}
                  active={active}
                  shortcut={i < 9 ? i + 1 : null}
                  onToggle={() => toggleTag(tag)}
                  onRemove={() => removeTagFromPalette(tag)}
                  draggable={!!onReorderTags}
                  dragging={dragTag === tag}
                  dropTarget={overTag === tag && dragTag !== null && dragTag !== tag}
                  onDragStart={handleDragStart(tag)}
                  onDragOver={handleDragOver(tag)}
                  onDragLeave={handleDragLeave(tag)}
                  onDragEnd={handleDragEnd}
                  onDrop={handleDrop(tag)}
                />
              );
            })}
            {orphanTags.length > 0 && (
              <>
                <span
                  className="mx-1 self-center text-[10px] uppercase tracking-wider text-[var(--color-text-muted)]"
                  title="These tags are saved on this row but not in the current palette."
                >
                  Not in palette
                </span>
                {orphanTags.map((tag) => (
                  <TagChip
                    key={`orphan-${tag}`}
                    tag={tag}
                    active
                    orphan
                    shortcut={null}
                    onToggle={() => toggleTag(tag)}
                  />
                ))}
              </>
            )}
          </div>
          <div className="mt-2 flex gap-2">
            <input
              type="text"
              value={newTag}
              onChange={(e) => setNewTag(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void addNewTag();
                }
              }}
              placeholder="Add failure mode…"
              className="flex-1 rounded-md border border-[var(--color-border-strong)] bg-white px-3 py-1.5 text-sm outline-none focus:border-[var(--color-cinc-green)]"
            />
            <button
              type="button"
              onClick={() => void addNewTag()}
              className="rounded-md border border-[var(--color-border-strong)] bg-white px-3 py-1.5 text-sm font-medium hover:bg-[var(--color-light-gray)]"
            >
              Add
            </button>
          </div>
          {tagError && (
            <div className="mt-1 text-xs text-[var(--color-status-flagged-fg)]">{tagError}</div>
          )}
        </Field>

        <div className="grid grid-cols-2 gap-4">
          <Field label="Severity">
            <Segmented
              value={severity}
              options={[
                { value: "low", label: "Low" },
                { value: "medium", label: "Medium" },
                { value: "high", label: "High" },
              ]}
              onChange={(v) => setSeverity(v as Severity)}
            />
          </Field>
          <Field label="Status">
            <Segmented
              value={status}
              options={[
                { value: "unreviewed", label: "Unreviewed" },
                { value: "reviewed", label: "Reviewed" },
                { value: "flagged", label: "Flagged" },
              ]}
              onChange={(v) => setStatus(v as AnnotationStatus)}
            />
          </Field>
        </div>

        <Field label="Notes">
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={3}
            className="w-full resize-y rounded-md border border-[var(--color-border-strong)] bg-white px-3 py-2 text-sm outline-none focus:border-[var(--color-cinc-green)]"
            placeholder="Freeform notes about this conversation…"
          />
        </Field>

        {error && (
          <div className="rounded-md border border-[var(--color-status-flagged-fg)]/40 bg-[var(--color-status-flagged-bg)] px-3 py-2 text-sm text-[var(--color-status-flagged-fg)]">
            {error}
          </div>
        )}
      </div>

      <div className="flex items-center gap-3 border-t border-[var(--color-border)] bg-[var(--color-light-gray)] px-6 py-3">
        <button
          type="button"
          onClick={save}
          disabled={saving || !dirty}
          className={`rounded-full px-5 py-2 text-sm font-semibold text-white shadow-sm transition ${
            saving || !dirty
              ? "cursor-not-allowed bg-[var(--color-cinc-green)]/50"
              : "bg-[var(--color-cinc-green)] hover:bg-[var(--color-cinc-green-hover)]"
          }`}
        >
          {saving ? "Saving…" : "Save"}
        </button>
        {savedFlash && (
          <span className="text-xs font-semibold text-[var(--color-status-sent-fg)]">
            Saved · written to CSV
          </span>
        )}
        <span className="ml-auto text-[11px] text-[var(--color-text-muted)]">
          <kbd>⌘</kbd> <kbd>↵</kbd> save & next unreviewed
        </span>
      </div>
    </div>
  );
}

function TagChip({
  tag,
  active,
  shortcut,
  onToggle,
  onRemove,
  orphan,
  draggable,
  dragging,
  dropTarget,
  onDragStart,
  onDragOver,
  onDragLeave,
  onDragEnd,
  onDrop,
}: {
  tag: string;
  active: boolean;
  shortcut: number | null;
  onToggle: () => void;
  onRemove?: () => void;
  orphan?: boolean;
  draggable?: boolean;
  dragging?: boolean;
  dropTarget?: boolean;
  onDragStart?: (e: React.DragEvent) => void;
  onDragOver?: (e: React.DragEvent) => void;
  onDragLeave?: (e: React.DragEvent) => void;
  onDragEnd?: (e: React.DragEvent) => void;
  onDrop?: (e: React.DragEvent) => void;
}) {
  const canDrag = !!draggable && !orphan;
  return (
    <span
      draggable={canDrag}
      onDragStart={canDrag ? onDragStart : undefined}
      onDragOver={canDrag ? onDragOver : undefined}
      onDragLeave={canDrag ? onDragLeave : undefined}
      onDragEnd={canDrag ? onDragEnd : undefined}
      onDrop={canDrag ? onDrop : undefined}
      title={canDrag ? "Drag to reorder — position sets the keyboard shortcut" : undefined}
      className={`group relative inline-flex items-center gap-1 rounded-full border pl-2.5 pr-1 py-1 text-xs font-medium transition ${
        canDrag ? "cursor-grab active:cursor-grabbing" : ""
      } ${dragging ? "opacity-40" : ""} ${
        dropTarget ? "ring-2 ring-[var(--color-cinc-green)] ring-offset-1" : ""
      } ${
        active
          ? orphan
            ? "border-[var(--color-status-edited-fg)]/50 bg-[var(--color-status-edited-bg)] text-[var(--color-status-edited-fg)]"
            : "border-[var(--color-cinc-green)] bg-[var(--color-cinc-green)] text-white"
          : "border-[var(--color-border-strong)] bg-white text-[var(--color-text)] hover:bg-[var(--color-light-gray)]"
      }`}
    >
      <button
        type="button"
        onClick={onToggle}
        className="flex items-center gap-1 outline-none"
      >
        <span>{tag}</span>
        {shortcut !== null && (
          <kbd
            className={`ml-1 ${active && !orphan ? "bg-white/20 text-white" : ""}`}
          >
            {shortcut}
          </kbd>
        )}
      </button>
      {onRemove && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onRemove();
          }}
          title={`Remove "${tag}" from palette`}
          className={`ml-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[11px] leading-none opacity-0 transition group-hover:opacity-100 ${
            active
              ? "text-white/80 hover:bg-white/20 hover:text-white"
              : "text-[var(--color-text-muted)] hover:bg-[var(--color-light-gray)] hover:text-[var(--color-status-flagged-fg)]"
          }`}
          aria-label={`Remove ${tag}`}
        >
          ×
        </button>
      )}
    </span>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
        {label}
      </label>
      {children}
    </div>
  );
}

function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="inline-flex overflow-hidden rounded-md border border-[var(--color-border-strong)]">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={`px-3 py-1.5 text-xs font-medium transition ${
            value === o.value
              ? "bg-[var(--color-cinc-green)] text-white"
              : "bg-white text-[var(--color-text)] hover:bg-[var(--color-light-gray)]"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
