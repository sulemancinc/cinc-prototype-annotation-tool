import type { ConversationRow } from "../types";
import { Badge } from "./Badge";
import { DiffView } from "./DiffView";

interface Props {
  row: ConversationRow;
  showDiff: boolean;
  onToggleDiff: () => void;
}

export function ConversationDetail({ row, showDiff, onToggleDiff }: Props) {
  const isSent = row.draft_status === "Sent";
  const isEdited = row.is_draft_edited === "true";
  const hasSent = (row.message_sent_by_cam ?? "").length > 0;
  const hasDraft = (row.message_drafted_by_ai ?? "").length > 0;
  const canDiff = hasDraft && hasSent;

  return (
    <div className="flex h-full flex-col">
      <header className="border-b border-[var(--color-border)] bg-white px-6 py-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={isSent ? "sent" : "discarded"}>{row.draft_status || "?"}</Badge>
          {isEdited && <Badge tone="edited">Edited</Badge>}
          {row.annotation_status === "reviewed" && <Badge tone="green">Reviewed</Badge>}
          {row.annotation_status === "flagged" && <Badge tone="flagged">Flagged</Badge>}
          <span className="ml-auto text-xs text-[var(--color-text-muted)]">
            {row.message_received_at}
          </span>
        </div>
        <div className="mt-2 truncate font-mono text-[11px] text-[var(--color-text-muted)]">
          {row.conversation_id}
        </div>
      </header>

      <div className="scrollbar-thin flex-1 space-y-4 overflow-y-auto px-6 py-4">
        <Section title="Message received">
          <PlainText text={row.message_received} />
        </Section>

        <Section title="AI draft">
          {hasDraft ? (
            <PlainText text={row.message_drafted_by_ai} />
          ) : (
            <EmptyState label="No AI draft" />
          )}
        </Section>

        <Section
          title="Sent by CAM"
          right={
            <ToggleDiff
              disabled={!canDiff}
              enabled={showDiff}
              onToggle={onToggleDiff}
            />
          }
        >
          {!isSent && !hasSent ? (
            <EmptyState label="Not sent — draft was discarded" />
          ) : showDiff && canDiff ? (
            <DiffView before={row.message_drafted_by_ai} after={row.message_sent_by_cam} />
          ) : hasSent ? (
            <PlainText text={row.message_sent_by_cam} />
          ) : (
            <EmptyState label="(empty)" />
          )}
        </Section>
      </div>
    </div>
  );
}

function Section({
  title,
  right,
  children,
}: {
  title: string;
  right?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-lg border border-[var(--color-border)] bg-white">
      <div className="flex items-center justify-between border-b border-[var(--color-border)] bg-[var(--color-light-gray)] px-4 py-2">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
          {title}
        </h3>
        {right}
      </div>
      <div className="p-4">{children}</div>
    </section>
  );
}

function PlainText({ text }: { text: string }) {
  return (
    <div className="whitespace-pre-wrap break-words text-sm leading-relaxed text-[var(--color-text)]">
      {text}
    </div>
  );
}

function EmptyState({ label }: { label: string }) {
  return <div className="text-sm text-[var(--color-text-muted)]">{label}</div>;
}

function ToggleDiff({
  enabled,
  disabled,
  onToggle,
}: {
  enabled: boolean;
  disabled: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      disabled={disabled}
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition ${
        disabled
          ? "cursor-not-allowed border-[var(--color-border)] text-[var(--color-text-muted)]/60"
          : enabled
          ? "border-[var(--color-cinc-green)] bg-[var(--color-cinc-green)] text-white"
          : "border-[var(--color-border-strong)] bg-white text-[var(--color-text)] hover:bg-[var(--color-light-gray)]"
      }`}
      title={disabled ? "No sent message to diff against" : "Toggle diff (d)"}
    >
      {enabled ? "Diff on" : "Show diff"}
      <kbd className="ml-1 opacity-70">d</kbd>
    </button>
  );
}
