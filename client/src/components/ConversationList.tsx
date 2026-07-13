import { useEffect, useRef } from "react";
import type { ConversationSummary } from "../types";
import { Badge } from "./Badge";

interface Props {
  items: ConversationSummary[];
  selectedIndex: number | null;
  onSelect: (index: number) => void;
}

export function ConversationList({ items, selectedIndex, onSelect }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const selectedRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (selectedRef.current && containerRef.current) {
      const btn = selectedRef.current;
      const con = containerRef.current;
      const top = btn.offsetTop;
      const bottom = top + btn.offsetHeight;
      if (top < con.scrollTop) con.scrollTop = top;
      else if (bottom > con.scrollTop + con.clientHeight) con.scrollTop = bottom - con.clientHeight;
    }
  }, [selectedIndex]);

  if (items.length === 0) {
    return (
      <div className="flex h-full items-center justify-center p-6 text-sm text-[var(--color-text-muted)]">
        No conversations match the current filters.
      </div>
    );
  }

  return (
    <div ref={containerRef} className="scrollbar-thin h-full overflow-y-auto">
      {items.map((item, i) => {
        const isSelected = item.row_index === selectedIndex;
        const isSent = item.draft_status === "Sent";
        const isEdited = item.is_draft_edited === "true";
        const isReviewed = item.annotation_status === "reviewed";
        const isFlagged = item.annotation_status === "flagged";
        const isAnnotated = isReviewed || isFlagged;

        return (
          <button
            key={item.row_index}
            ref={isSelected ? selectedRef : null}
            type="button"
            onClick={() => onSelect(item.row_index)}
            className={`flex w-full items-start gap-2 border-b border-[var(--color-border)] px-3 py-3 text-left transition ${
              isSelected
                ? "bg-[var(--color-light-gray)] border-l-4 border-l-[var(--color-cinc-green)] pl-2"
                : isReviewed
                ? "bg-[var(--color-list-reviewed-bg)] hover:bg-[var(--color-light-gray)]/60"
                : "bg-white hover:bg-[var(--color-light-gray)]/60"
            }`}
            style={{ contentVisibility: "auto", containIntrinsicSize: "auto 96px" }}
          >
            <span
              className={`mt-0.5 shrink-0 select-none font-mono text-[11px] tabular-nums ${
                isReviewed
                  ? "text-[var(--color-text-muted)]/60"
                  : "text-[var(--color-text-muted)]"
              }`}
              style={{ width: 32, textAlign: "right" }}
              aria-label={`Row ${i + 1}`}
            >
              {i + 1}
            </span>
            <div className={`min-w-0 flex-1 ${isReviewed && !isFlagged ? "opacity-55" : ""}`}>
              <div className="flex items-center gap-2">
                <Badge tone={isSent ? "sent" : "discarded"}>{item.draft_status || "?"}</Badge>
                {isEdited && <Badge tone="edited">Edited</Badge>}
                {isFlagged && <Badge tone="flagged">Flagged</Badge>}
                {isAnnotated && !isFlagged && (
                  <span
                    aria-label="reviewed"
                    className="text-xs font-bold text-[var(--color-cinc-green)]"
                    title="Reviewed"
                  >
                    ✓
                  </span>
                )}
                <span className="ml-auto text-[11px] text-[var(--color-text-muted)]">
                  {formatDate(item.message_received_at)}
                </span>
              </div>
              <div
                className={`mt-1 text-[13px] leading-snug ${
                  isReviewed ? "font-normal" : "font-medium"
                } text-[var(--color-text)]`}
                style={{
                  display: "-webkit-box",
                  WebkitLineClamp: 2,
                  WebkitBoxOrient: "vertical",
                  overflow: "hidden",
                }}
              >
                {item.preview || "(empty)"}
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
}

function formatDate(s: string): string {
  if (!s) return "";
  const d = new Date(s);
  if (isNaN(d.getTime())) return s.slice(0, 16);
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
