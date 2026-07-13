export const ORIGINAL_COLUMNS = [
  "conversation_id",
  "message_received_at",
  "message_received",
  "message_drafted_by_ai",
  "message_sent_by_cam",
  "draft_status",
  "is_draft_edited",
] as const;

export const ANNOTATION_COLUMNS = [
  "annotation_failure_modes",
  "annotation_notes",
  "annotation_severity",
  "annotation_status",
  "annotated_at",
] as const;

export const ALL_COLUMNS = [...ORIGINAL_COLUMNS, ...ANNOTATION_COLUMNS] as const;

export type OriginalColumn = (typeof ORIGINAL_COLUMNS)[number];
export type AnnotationColumn = (typeof ANNOTATION_COLUMNS)[number];
export type Column = (typeof ALL_COLUMNS)[number];

export type DraftStatus = "Sent" | "Discarded" | string;
export type AnnotationStatus = "unreviewed" | "reviewed" | "flagged";
export type AnnotationSeverity = "low" | "medium" | "high" | "";

export interface ConversationRow {
  conversation_id: string;
  message_received_at: string;
  message_received: string;
  message_drafted_by_ai: string;
  message_sent_by_cam: string;
  draft_status: string;
  is_draft_edited: string;
  annotation_failure_modes: string;
  annotation_notes: string;
  annotation_severity: string;
  annotation_status: string;
  annotated_at: string;
}

export interface ConversationSummary {
  row_index: number;
  conversation_id: string;
  message_received_at: string;
  draft_status: string;
  is_draft_edited: string;
  annotation_failure_modes: string;
  annotation_severity: string;
  annotation_status: string;
  annotated_at: string;
  preview: string;
}

export interface AnnotationUpdate {
  annotation_failure_modes?: string;
  annotation_notes?: string;
  annotation_severity?: string;
  annotation_status?: string;
}
