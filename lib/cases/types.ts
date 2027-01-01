export const CATEGORIES = [
  "theft",
  "robbery",
  "assault",
  "sexual_violence",
  "domestic_violence",
  "fraud",
  "cybercrime",
  "corruption_bribery",
  "police_misconduct",
  "other",
] as const;

export type CaseCategory = (typeof CATEGORIES)[number];

export const STATUSES = [
  "submitted",
  "under_review",
  "awaiting_information",
  "in_progress",
  "referred",
  "resolved",
  "closed",
] as const;

export type CaseStatus = (typeof STATUSES)[number];

export const PRIORITIES = ["low", "medium", "high", "urgent"] as const;
export type Priority = (typeof PRIORITIES)[number];

export type UserRole = "reporter" | "officer" | "supervisor";
export type ReviewStatus = "pending" | "accepted" | "corrected" | "rejected";
export type VerificationDecision = "accepted" | "requires_information" | "referred";

export const CATEGORY_LABELS: Record<CaseCategory, string> = {
  theft: "Theft / Stealing",
  robbery: "Robbery (with violence or threats)",
  assault: "Assault / Physical injury",
  sexual_violence: "Sexual violence or assault",
  domestic_violence: "Domestic / intimate-partner violence",
  fraud: "Fraud / False pretences",
  cybercrime: "Cybercrime / Online fraud or hacking",
  corruption_bribery: "Bribery / Corruption",
  police_misconduct: "Police misconduct / Excess of force",
  other: "Other incident",
};

export const STATUS_LABELS: Record<CaseStatus, string> = {
  submitted: "Submitted",
  under_review: "Under review",
  awaiting_information: "Awaiting your information",
  in_progress: "In progress",
  referred: "Referred to another agency",
  resolved: "Resolved (awaiting closure)",
  closed: "Closed",
};

export const STATUS_BADGE_CLASSES: Record<CaseStatus, string> = {
  submitted: "bg-slate-100 text-slate-800 border-slate-200 dark:bg-slate-800 dark:text-slate-100 dark:border-slate-700",
  under_review: "bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-950 dark:text-blue-200 dark:border-blue-800",
  awaiting_information: "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950 dark:text-amber-200 dark:border-amber-800",
  in_progress: "bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-950 dark:text-indigo-200 dark:border-indigo-800",
  referred: "bg-purple-50 text-purple-800 border-purple-200 dark:bg-purple-950 dark:text-purple-200 dark:border-purple-800",
  resolved: "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-200 dark:border-emerald-800",
  closed: "bg-zinc-100 text-zinc-700 border-zinc-300 dark:bg-zinc-800 dark:text-zinc-200 dark:border-zinc-700",
};

export const PRIORITY_LABELS: Record<Priority, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
  urgent: "Urgent",
};

export const OUTCOME_CATEGORIES = [
  { value: "investigation_completed", label: "Investigation completed" },
  { value: "referred_to_dpp_court", label: "Referred for prosecution / court process" },
  { value: "referred_to_other_agency", label: "Referred to another agency (e.g. EACC, IPOA, DCI)" },
  { value: "no_sufficient_evidence", label: "Insufficient evidence to proceed further" },
  { value: "resolved_mediation_agreement", label: "Resolved through lawful agreement / complainant follow-up" },
  { value: "administrative_action_taken", label: "Internal administrative action taken" },
  { value: "withdrawn_or_duplicate", label: "Duplicate report / administrative closure" },
] as const;

export const DOCUMENT_CLASSIFICATIONS = [
  { value: "supporting_evidence", label: "Supporting evidence" },
  { value: "medical_record", label: "Medical / PRC document" },
  { value: "receipt_or_ownership", label: "Receipt / ownership proof" },
  { value: "screenshot_or_digital", label: "Screenshot / digital record" },
  { value: "identification_document", label: "Identification / reference document" },
  { value: "other", label: "Other" },
] as const;

export const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB
export const ALLOWED_MIME_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export interface Profile {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  account_status: string;
  verification_status: string;
  created_at: string;
}

export interface CaseRow {
  id: string;
  reference_number: string;
  reporter_id: string;
  category: CaseCategory;
  description: string;
  incident_datetime: string;
  location: string;
  contact_info: string | null;
  status: CaseStatus;
  priority: Priority;
  assigned_officer_id: string | null;
  verification_decision: VerificationDecision | null;
  verified_by: string | null;
  verified_at: string | null;
  is_demo: boolean;
  created_at: string;
  updated_at: string;
  closed_at: string | null;
}

export interface StatusHistoryRow {
  id: string;
  case_id: string;
  previous_status: string | null;
  new_status: string;
  changed_by: string;
  public_update: string;
  created_at: string;
}

export interface InternalNoteRow {
  id: string;
  case_id: string;
  author_id: string;
  note: string;
  created_at: string;
}

export interface DocumentRow {
  id: string;
  case_id: string;
  uploaded_by: string;
  storage_key: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  file_hash: string | null;
  document_classification: string;
  access_level: "reporter_and_staff" | "staff_only";
  created_at: string;
}

export interface LegalReference {
  source_id: string;
  title: string;
  authority: string;
  section: string;
  section_title: string;
  url: string;
  excerpt_type: "verbatim" | "summary";
  excerpt: string;
  why_relevant: string;
}

export interface AIAssessment {
  id: string;
  case_id: string;
  model_version: string;
  suggested_category: string;
  suggested_subcategory: string | null;
  classification_rationale: string;
  summary: string;
  legal_references: LegalReference[];
  missing_information: string[];
  suggested_actions: string[];
  progress_assessment: string;
  limitations: string;
  review_status: ReviewStatus;
  reviewed_by: string | null;
  reviewed_at: string | null;
  human_review_notes: string | null;
  corrected_category: string | null;
  created_by: string | null;
  created_at: string;
}

export interface AuditEvent {
  id: string;
  actor_id: string | null;
  case_id: string | null;
  action: string;
  target_type: string | null;
  target_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface CaseOutcome {
  id: string;
  case_id: string;
  outcome_category: string;
  closure_reason: string;
  recorded_by: string;
  created_at: string;
}

export interface ReporterFeedback {
  id: string;
  case_id: string;
  reporter_id: string;
  rating: number;
  feedback: string;
  created_at: string;
}

export interface NotificationRow {
  id: string;
  user_id: string;
  case_id: string | null;
  title: string;
  body: string;
  read_at: string | null;
  created_at: string;
}

export interface HandlingTarget {
  category: CaseCategory;
  review_due_hours: number;
  resolution_due_hours: number;
  updated_at?: string;
}

export const DEFAULT_HANDLING_TARGETS: Record<CaseCategory, { review_due_hours: number; resolution_due_hours: number }> = {
  theft: { review_due_hours: 72, resolution_due_hours: 720 },
  robbery: { review_due_hours: 24, resolution_due_hours: 504 },
  assault: { review_due_hours: 48, resolution_due_hours: 504 },
  sexual_violence: { review_due_hours: 24, resolution_due_hours: 720 },
  domestic_violence: { review_due_hours: 24, resolution_due_hours: 336 },
  fraud: { review_due_hours: 96, resolution_due_hours: 1440 },
  cybercrime: { review_due_hours: 96, resolution_due_hours: 1440 },
  corruption_bribery: { review_due_hours: 72, resolution_due_hours: 1080 },
  police_misconduct: { review_due_hours: 48, resolution_due_hours: 720 },
  other: { review_due_hours: 72, resolution_due_hours: 720 },
};

export function computeOverdueInfo(
  status: string,
  createdAtIso: string,
  reviewHours: number,
  resolutionHours: number,
  nowMs: number = Date.now(),
): { overdue: boolean; reason: string | null } {
  if (status === "closed" || status === "referred") return { overdue: false, reason: null };
  const created = new Date(createdAtIso).getTime();
  const ageHours = (nowMs - created) / 36e5;
  if ((status === "submitted" || status === "under_review") && ageHours > reviewHours) {
    return { overdue: true, reason: `Review target exceeded (${Math.round(ageHours)}h elapsed vs ${reviewHours}h target)` };
  }
  if (ageHours > resolutionHours) {
    return { overdue: true, reason: `Resolution target exceeded (${Math.round(ageHours)}h elapsed vs ${resolutionHours}h target)` };
  }
  return { overdue: false, reason: null };
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("en-KE", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Nairobi",
  }).format(new Date(iso));
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
