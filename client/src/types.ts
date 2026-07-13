export interface ConversationRow {
  row_index: number;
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

export type Severity = "" | "low" | "medium" | "high";
export type AnnotationStatus = "unreviewed" | "reviewed" | "flagged";
