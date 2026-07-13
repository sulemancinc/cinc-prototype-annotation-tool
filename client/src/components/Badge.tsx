import type { ReactNode } from "react";

type Tone = "sent" | "discarded" | "edited" | "flagged" | "neutral" | "green";

const TONE_CLASSES: Record<Tone, string> = {
  sent: "bg-[var(--color-status-sent-bg)] text-[var(--color-status-sent-fg)]",
  discarded: "bg-[var(--color-status-discarded-bg)] text-[var(--color-status-discarded-fg)]",
  edited: "bg-[var(--color-status-edited-bg)] text-[var(--color-status-edited-fg)]",
  flagged: "bg-[var(--color-status-flagged-bg)] text-[var(--color-status-flagged-fg)]",
  neutral: "bg-[var(--color-light-gray)] text-[var(--color-text)]",
  green: "bg-[var(--color-cinc-green)] text-white",
};

export function Badge({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold tracking-wide uppercase ${TONE_CLASSES[tone]}`}
    >
      {children}
    </span>
  );
}
