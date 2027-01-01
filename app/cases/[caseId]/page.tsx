import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { SetupNotice } from "@/components/setup-notice";
import { StatusBadge } from "@/components/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DocumentUpload } from "@/components/cases/document-upload";
import { FeedbackForm } from "@/components/cases/feedback-form";
import { AssessmentPanel } from "@/components/cases/assessment-panel";
import { AssignControl, CloseCaseForm, InternalNoteForm, StatusUpdateForm } from "@/components/cases/staff-controls";
import { getSessionProfile } from "@/lib/auth";
import { hasEnvVars } from "@/lib/utils";
import {
  CATEGORY_LABELS, DEFAULT_HANDLING_TARGETS, OUTCOME_CATEGORIES, PRIORITY_LABELS, STATUS_LABELS,
  computeOverdueInfo, formatBytes, formatDateTime,
  type AIAssessment, type AuditEvent, type CaseOutcome, type CaseRow,
  type DocumentRow, type InternalNoteRow, type ReporterFeedback, type StatusHistoryRow,
} from "@/lib/cases/types";

export const dynamic = "force-dynamic";
interface AssignmentRow {
  id: string;
  assigned_to: string;
  assigned_by: string;
  assigned_at: string;
  ended_at: string | null;
}

export default async function CaseDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ created?: string }>;
}) {
  if (!hasEnvVars) return <AppShell><SetupNotice /></AppShell>;
  const { id } = await params;
  const { created } = await searchParams;
  const { supabase, userId, profile } = await getSessionProfile();

  if (!supabase || !userId) {
    return <AppShell><p className="text-center py-12">Please <Link href="/auth/login" className="underline">sign in</Link> to view this case.</p></AppShell>;
  }

  // Postgres RLS guarantees this returns null for unauthorized users.
  const { data: caseData } = await supabase.from("cases").select("*").eq("id", id).maybeSingle();
  const c = caseData as CaseRow | null;

  if (!c) {
    return (
      <AppShell>
        <Card className="max-w-xl mx-auto mt-10">
          <CardHeader><CardTitle>Case not found or access denied</CardTitle></CardHeader>
          <CardContent className="space-y-4 text-sm text-muted-foreground">
            <p>This case either does not exist, is assigned to another officer, or belongs to a different reporter. Access is enforced by database row-level security.</p>
            <Button asChild variant="outline"><Link href={profile?.role === "officer" || profile?.role === "supervisor" ? "/officer" : "/my-reports"}>Back to workspace</Link></Button>
          </CardContent>
        </Card>
      </AppShell>
    );
  }

  const role = profile?.role ?? "reporter";
  const isStaff = role === "officer" || role === "supervisor";
  const isSupervisor = role === "supervisor";
  const isOwner = c.reporter_id === userId;
  const canWork = isSupervisor || (role === "officer" && c.assigned_officer_id === userId);

  const [
    { data: historyData },
    { data: docsData },
    { data: outcomeData },
    { data: feedbackData },
    { data: targetData },
  ] = await Promise.all([
    supabase.from("case_status_history").select("*").eq("case_id", c.id).order("created_at", { ascending: true }),
    supabase.from("case_documents").select("*").eq("case_id", c.id).order("created_at", { ascending: false }),
    supabase.from("case_outcomes").select("*").eq("case_id", c.id).maybeSingle(),
    isOwner ? supabase.from("reporter_feedback").select("*").eq("case_id", c.id).maybeSingle() : Promise.resolve({ data: null }),
    supabase.from("handling_targets").select("review_due_hours, resolution_due_hours").eq("category", c.category).maybeSingle(),
  ]);

  const history = (historyData ?? []) as StatusHistoryRow[];
  const documents = (docsData ?? []) as DocumentRow[];
  const outcome = (outcomeData as CaseOutcome | null) ?? null;
  const feedback = (feedbackData as ReporterFeedback | null) ?? null;
  const target = targetData ?? DEFAULT_HANDLING_TARGETS[c.category];
  const overdue = computeOverdueInfo(c.status, c.created_at, target.review_due_hours, target.resolution_due_hours);

  let internalNotes: InternalNoteRow[] = [];
  let assignments: AssignmentRow[] = [];
  let assessments: AIAssessment[] = [];
  let auditEvents: AuditEvent[] = [];
  let officers: { id: string; name: string; email: string; role: string }[] = [];
  const nameMap: Record<string, string> = {};

  if (isStaff) {
    const [notesRes, assignRes, aiRes, auditRes, staffRes] = await Promise.all([
      supabase.from("case_internal_notes").select("*").eq("case_id", c.id).order("created_at", { ascending: false }),
      supabase.from("case_assignments").select("id, assigned_to, assigned_by, assigned_at, ended_at").eq("case_id", c.id).order("assigned_at", { ascending: false }),
      supabase.from("ai_assessments").select("*").eq("case_id", c.id).order("created_at", { ascending: false }),
      supabase.from("audit_events").select("*").eq("case_id", c.id).order("created_at", { ascending: false }).limit(40),
      supabase.from("profiles").select("id, name, email, role").in("role", ["officer", "supervisor"]).eq("account_status", "active"),
    ]);
    internalNotes = (notesRes.data ?? []) as InternalNoteRow[];
    assignments = (assignRes.data ?? []) as AssignmentRow[];
    assessments = (aiRes.data ?? []) as AIAssessment[];
    auditEvents = (auditRes.data ?? []) as AuditEvent[];
    officers = (staffRes.data ?? []) as { id: string; name: string; email: string; role: string }[];
  }

  // Build actor/author display names for staff views (and reporter views of public history timestamps).
  const { data: allVisibleProfiles } = isStaff
    ? await supabase.from("profiles").select("id, name, email")
    : { data: [{ id: userId, name: profile?.name ?? "Reporter", email: profile?.email ?? "" }] };
  for (const p of (allVisibleProfiles ?? []) as { id: string; name: string; email: string }[]) {
    nameMap[p.id] = p.name || p.email || p.id.slice(0, 8);
  }

  return (
    <AppShell>
      {created === "1" && (
        <div className="mb-6 rounded-lg border border-emerald-300 bg-emerald-50 p-4 text-sm text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-100">
          Report submitted successfully. Your reference number is <strong className="font-mono">{c.reference_number}</strong>.
        </div>
      )}

      <div className="mb-6 space-y-3">
        <Link href={isStaff ? "/officer" : "/my-reports"} className="text-sm text-muted-foreground hover:underline">← Back to {isStaff ? "case queue" : "my reports"}</Link>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-mono font-bold tracking-tight">{c.reference_number}</h1>
            <p className="text-muted-foreground mt-1 font-medium">{CATEGORY_LABELS[c.category]}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {c.is_demo && <Badge variant="secondary">Synthetic demo</Badge>}
            {overdue.overdue && <span className="inline-flex items-center rounded-md bg-amber-100 text-amber-900 px-2.5 py-1 text-xs font-semibold border border-amber-300">Overdue</span>}
            <StatusBadge status={c.status} />
          </div>
        </div>
        {overdue.reason && <p className="text-xs text-amber-700 dark:text-amber-400 font-medium">{overdue.reason}</p>}
        {isStaff && !canWork && (
          <div className="rounded-lg border bg-muted/40 p-3 text-xs text-muted-foreground">
            {c.assigned_officer_id
              ? "This case is assigned to another officer. You have read-only triage access; only the assigned officer or a supervisor can update it."
              : "This case is unassigned. Take the case below (or have a supervisor assign you) to record status updates and notes."}
          </div>
        )}
      </div>

      <div className="grid lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-2 space-y-6">
          {/* Case details */}
          <Card>
            <CardHeader><CardTitle className="text-lg">Incident report</CardTitle></CardHeader>
            <CardContent className="space-y-4 text-sm">
              <p className="whitespace-pre-wrap leading-relaxed">{c.description}</p>
              <div className="grid sm:grid-cols-2 gap-3 pt-3 border-t text-xs">
                <div><span className="text-muted-foreground block">Incident date &amp; time</span><strong>{formatDateTime(c.incident_datetime)}</strong></div>
                <div><span className="text-muted-foreground block">Submitted at</span><strong>{formatDateTime(c.created_at)}</strong></div>
                <div><span className="text-muted-foreground block">Location</span><strong>{c.location}</strong></div>
                <div><span className="text-muted-foreground block">Priority</span><strong>{PRIORITY_LABELS[c.priority]}</strong></div>
                {isStaff && (
                  <div><span className="text-muted-foreground block">Reporter contact info</span><strong>{c.contact_info || "Not provided"}</strong></div>
                )}
                <div>
                  <span className="text-muted-foreground block">Intake / verification decision</span>
                  <strong>
                    {c.verification_decision === "accepted" ? "Accepted for processing" : c.verification_decision === "requires_information" ? "Requires additional information" : c.verification_decision === "referred" ? "Referred elsewhere" : "Not yet recorded"}
                  </strong>
                  {c.verified_at && <span className="text-muted-foreground ml-1">({formatDateTime(c.verified_at)})</span>}
                </div>
              </div>
              {isStaff && c.contact_info === null && (
                <p className="text-xs text-muted-foreground">Reporter did not provide extra contact info; notifications are sent to their registered account.</p>
              )}
            </CardContent>
          </Card>

          {/* AI assessment — staff only */}
          {isStaff && (
            <div className="space-y-4">
              {assessments.length === 0 ? (
                <Card>
                  <CardContent className="p-5 text-sm text-muted-foreground space-y-3">
                    <p>No AI assessment has been generated for this case yet.</p>
                  </CardContent>
                </Card>
              ) : (
                assessments.map((a) => <AssessmentPanel key={a.id} assessment={a} showReviewForm={canWork} />)
              )}
            </div>
          )}

          {/* Public timeline */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Status &amp; progress timeline</CardTitle>
              <CardDescription>Timestamped public updates visible to the reporter. Internal notes are never listed here.</CardDescription>
            </CardHeader>
            <CardContent>
              <ol className="relative border-l ml-2 space-y-6">
                {history.map((h, idx) => (
                  <li key={h.id} className="ml-5">
                    <span className={`absolute -left-[7px] mt-1 h-3.5 w-3.5 rounded-full border-2 border-background ${idx === history.length - 1 ? "bg-emerald-600" : "bg-muted-foreground/40"}`} />
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <StatusBadge status={h.new_status} />
                      <span className="text-xs text-muted-foreground">{formatDateTime(h.created_at)}</span>
                      {h.previous_status && <span className="text-[11px] text-muted-foreground">(from {h.previous_status.replace(/_/g, " ")})</span>}
                    </div>
                    <p className="text-sm leading-relaxed">{h.public_update}</p>
                    {isStaff && <p className="text-[11px] text-muted-foreground mt-1">By: {nameMap[h.changed_by] ?? "Staff member"}</p>}
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>

          {/* Outcome */}
          {outcome && (
            <Card className="border-emerald-200 dark:border-emerald-900">
              <CardHeader><CardTitle className="text-lg">Recorded case outcome</CardTitle></CardHeader>
              <CardContent className="text-sm space-y-2">
                <p><strong>Outcome category:</strong> {OUTCOME_CATEGORIES.find((o) => o.value === outcome.outcome_category)?.label ?? outcome.outcome_category}</p>
                <p><strong>Closure reason:</strong> {outcome.closure_reason}</p>
                <p className="text-xs text-muted-foreground">Recorded on {formatDateTime(outcome.created_at)}</p>
              </CardContent>
            </Card>
          )}

          {/* Documents */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Case documents ({documents.length})</CardTitle>
              <CardDescription>Private files served via short-lived signed links. Every download is audit-logged.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {documents.length === 0 ? (
                <p className="text-sm text-muted-foreground">No documents uploaded{!isOwner && !isStaff ? "" : " yet"}.</p>
              ) : (
                <ul className="space-y-2.5">
                  {documents.map((d) => (
                    <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 text-sm">
                      <div className="space-y-0.5 min-w-0">
                        <p className="font-medium truncate">{d.file_name}</p>
                        <p className="text-xs text-muted-foreground">
                          {formatBytes(d.size_bytes)} · {d.access_level === "staff_only" ? "Staff only" : "Reporter & staff"} · {formatDateTime(d.created_at)}
                        </p>
                        {d.file_hash && <p className="text-[10px] text-muted-foreground font-mono">SHA-256: {d.file_hash.slice(0, 16)}…</p>}
                      </div>
                      <Button asChild variant="outline" size="sm">
                        <a href={`/api/documents/${d.id}/download`} target="_blank" rel="noopener noreferrer">View / download</a>
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
              {(isOwner || isStaff) && <DocumentUpload caseId={c.id} isStaff={isStaff} />}
            </CardContent>
          </Card>

          {/* Feedback (reporter on resolved/closed, staff view) */}
          {isOwner && (c.status === "resolved" || c.status === "closed") && (
            <Card>
              <CardHeader><CardTitle className="text-lg">Feedback on case handling</CardTitle></CardHeader>
              <CardContent><FeedbackForm caseId={c.id} existing={feedback} /></CardContent>
            </Card>
          )}
          {isStaff && feedback && (
            <Card>
              <CardHeader><CardTitle className="text-lg">Reporter handling feedback</CardTitle></CardHeader>
              <CardContent className="text-sm space-y-1">
                <p><strong>Rating:</strong> {feedback.rating} / 5</p>
                <p className="text-muted-foreground">{feedback.feedback || "(No written comments)"}</p>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Sidebar */}
        <div className="space-y-6">
          {/* Assignment */}
          {isStaff && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Assignment</CardTitle>
                <CardDescription className="text-xs">
                  {c.assigned_officer_id ? `Assigned officer: ${nameMap[c.assigned_officer_id] ?? "Assigned officer"}` : "Currently unassigned"}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <AssignControl
                  caseId={c.id} currentAssigneeId={c.assigned_officer_id} officers={officers}
                  isSupervisor={isSupervisor} userId={userId}
                />
                {assignments.length > 0 && (
                  <div className="mt-4 pt-3 border-t space-y-1.5 text-xs text-muted-foreground">
                    <p className="font-semibold text-foreground">Assignment history</p>
                    {assignments.map((a) => (
                      <p key={a.id}>{nameMap[a.assigned_to] ?? "Staff"} — {formatDateTime(a.assigned_at)} {a.ended_at ? `(ended ${formatDateTime(a.ended_at)})` : "(active)"}</p>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* Officer status controls */}
          {isStaff && canWork && (
            <Card>
              <CardHeader className="pb-3"><CardTitle className="text-base">Update status &amp; verification</CardTitle></CardHeader>
              <CardContent><StatusUpdateForm caseId={c.id} currentStatus={c.status} currentPriority={c.priority} /></CardContent>
            </Card>
          )}

          {/* Internal notes */}
          {isStaff && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Internal notes ({internalNotes.length})</CardTitle>
                <CardDescription className="text-xs">Stored in a separate table — inaccessible to reporters via UI or database API.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {internalNotes.map((n) => (
                  <div key={n.id} className="rounded-md bg-muted/50 p-3 text-xs space-y-1">
                    <p className="font-semibold">{nameMap[n.author_id] ?? "Staff"} · {formatDateTime(n.created_at)}</p>
                    <p className="whitespace-pre-wrap leading-relaxed">{n.note}</p>
                  </div>
                ))}
                {canWork && <InternalNoteForm caseId={c.id} />}
              </CardContent>
            </Card>
          )}

          {/* Closure */}
          {isStaff && canWork && c.status !== "closed" && (
            <Card>
              <CardHeader className="pb-3"><CardTitle className="text-base">Close case with outcome</CardTitle></CardHeader>
              <CardContent><CloseCaseForm caseId={c.id} /></CardContent>
            </Card>
          )}

          {/* Audit trail (staff) */}
          {isStaff && (
            <Card>
              <CardHeader className="pb-3"><CardTitle className="text-base">Audit trail</CardTitle></CardHeader>
              <CardContent className="space-y-2.5 max-h-[420px] overflow-y-auto">
                {auditEvents.length === 0 ? <p className="text-xs text-muted-foreground">No audit entries visible.</p> : auditEvents.map((e) => (
                  <div key={e.id} className="border-b pb-2 last:border-0 text-xs space-y-0.5">
                    <p className="font-mono font-semibold text-[11px]">{e.action}</p>
                    <p className="text-muted-foreground">{formatDateTime(e.created_at)} · {nameMap[e.actor_id ?? ""] ?? "System/user"}</p>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          {/* Reporter reference card */}
          {!isStaff && (
            <Card>
              <CardHeader className="pb-3"><CardTitle className="text-base">What am I seeing?</CardTitle></CardHeader>
              <CardContent className="text-xs text-muted-foreground space-y-2">
                <p>You see public status updates written for you by case officers. Internal investigation notes and advisory AI analysis are not visible to reporters.</p>
                <p>Current status: <strong>{STATUS_LABELS[c.status]}</strong>.</p>
                <p>Keep your reference number <strong className="font-mono">{c.reference_number}</strong> for follow-up. You can upload additional documents above.</p>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </AppShell>
  );
}
