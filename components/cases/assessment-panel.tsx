"use client";

import { useActionState, useState, useTransition } from "react";
import Link from "next/link";
import { reviewAssessmentAction, regenerateAssessmentAction, type ActionState } from "@/app/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CATEGORIES, CATEGORY_LABELS, type AIAssessment, type CaseCategory } from "@/lib/cases/types";
import { ExternalLink, FileSearch } from "lucide-react";

const REVIEW_LABELS: Record<string, { label: string; className: string }> = {
  pending: { label: "Pending human review", className: "bg-amber-100 text-amber-900 border-amber-200 dark:bg-amber-950 dark:text-amber-200" },
  accepted: { label: "Accepted by officer", className: "bg-emerald-100 text-emerald-900 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-200" },
  corrected: { label: "Corrected by human reviewer", className: "bg-blue-100 text-blue-900 border-blue-200 dark:bg-blue-950 dark:text-blue-200" },
  rejected: { label: "Rejected by human reviewer", className: "bg-red-100 text-red-900 border-red-200 dark:bg-red-950 dark:text-red-200" },
};

function ReviewForm({ assessment }: { assessment: AIAssessment }) {
  const [state, formAction, isPending] = useActionState<ActionState, FormData>(reviewAssessmentAction, {});
  const [mode, setMode] = useState<string>(assessment.review_status === "pending" ? "accepted" : assessment.review_status);
  const fieldClass = "flex min-h-9 w-full rounded-md border border-input bg-transparent px-2.5 py-1.5 text-sm";

  return (
    <form action={formAction} className="space-y-2.5 rounded-lg border p-3 bg-muted/20">
      <input type="hidden" name="assessment_id" value={assessment.id} />
      <input type="hidden" name="case_id" value={assessment.case_id} />
      <p className="text-xs font-semibold">Record your review decision (audited)</p>
      <select name="review_status" value={mode} onChange={(e) => setMode(e.target.value)} className={fieldClass}>
        <option value="accepted">Accept suggestion</option>
        <option value="corrected">Correct suggestion</option>
        <option value="rejected">Reject suggestion</option>
      </select>
      {mode === "corrected" && (
        <div className="space-y-2">
          <select name="corrected_category" defaultValue={assessment.suggested_category} className={fieldClass}>
            {CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>)}
          </select>
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <input type="checkbox" name="apply_category" /> Also update the official case category to this corrected category
          </label>
        </div>
      )}
      <textarea name="review_notes" rows={2} placeholder="Reviewer notes / reason for decision (required for corrections and rejections)" className={fieldClass} />
      {state.error && <p className="text-xs text-red-600">{state.error}</p>}
      {state.success && <p className="text-xs text-emerald-700 dark:text-emerald-400">{state.success}</p>}
      <Button type="submit" size="sm" variant="outline" disabled={isPending}>{isPending ? "Saving…" : "Save review decision"}</Button>
    </form>
  );
}

export function AssessmentPanel({ assessment, showReviewForm }: { assessment: AIAssessment; showReviewForm: boolean }) {
  const [pending, startTransition] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const review = REVIEW_LABELS[assessment.review_status] ?? REVIEW_LABELS.pending;

  return (
    <Card className="border-indigo-200 dark:border-indigo-900">
      <CardHeader className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-lg flex items-center gap-2"><FileSearch className="h-5 w-5 text-indigo-600" /> AI-assisted analysis (advisory)</CardTitle>
          <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-md border ${review.className}`}>{review.label}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <Badge variant="secondary">Model: {assessment.model_version}</Badge>
          <span>Generated {new Date(assessment.created_at).toLocaleString("en-KE", { timeZone: "Africa/Nairobi" })}</span>
          <button
            type="button" className="text-indigo-700 dark:text-indigo-300 hover:underline ml-auto"
            disabled={pending}
            onClick={() => startTransition(async () => {
              const res = await regenerateAssessmentAction(assessment.case_id);
              setMsg(res.success ?? res.error ?? null);
            })}
          >{pending ? "Re-running…" : "↻ Run new assessment version"}</button>
        </div>
        {msg && <p className="text-xs text-emerald-700 dark:text-emerald-400">{msg}</p>}
      </CardHeader>

      <CardContent className="space-y-5 text-sm">
        <div className="rounded-lg bg-muted/40 p-3.5 space-y-2">
          <p><strong>Suggested classification:</strong> {CATEGORY_LABELS[assessment.suggested_category as CaseCategory] ?? assessment.suggested_category}</p>
          <p className="text-xs text-muted-foreground">{assessment.classification_rationale}</p>
          <p className="pt-1">{assessment.summary}</p>
        </div>

        <div>
          <h4 className="font-semibold text-xs uppercase tracking-wide text-muted-foreground mb-2">Progress vs. procedural timing guidance</h4>
          <p className="rounded-md border p-3 text-xs leading-relaxed">{assessment.progress_assessment}</p>
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          <div>
            <h4 className="font-semibold text-xs uppercase tracking-wide text-muted-foreground mb-2">Potential information gaps ({assessment.missing_information.length})</h4>
            <ul className="space-y-1.5 text-xs list-disc pl-4 text-muted-foreground">
              {assessment.missing_information.length === 0 ? <li>No obvious gaps detected by rules.</li> : assessment.missing_information.map((m, i) => <li key={i}>{m}</li>)}
            </ul>
          </div>
          <div>
            <h4 className="font-semibold text-xs uppercase tracking-wide text-muted-foreground mb-2">Suggested next steps (for human review)</h4>
            <ol className="space-y-1.5 text-xs list-decimal pl-4 text-muted-foreground">
              {assessment.suggested_actions.map((a, i) => <li key={i}>{a}</li>)}
            </ol>
          </div>
        </div>

        <div>
          <h4 className="font-semibold text-xs uppercase tracking-wide text-muted-foreground mb-3">Retrieved legal sources ({assessment.legal_references.length})</h4>
          <div className="space-y-3">
            {assessment.legal_references.map((ref, idx) => (
              <div key={`${ref.source_id}-${idx}`} className="rounded-lg border p-3.5 space-y-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-sm">{ref.title} — {ref.section}</p>
                    <p className="text-xs text-muted-foreground">{ref.section_title}</p>
                  </div>
                  <Badge variant="outline" className={ref.excerpt_type === "verbatim" ? "border-emerald-300 text-emerald-800 dark:text-emerald-300" : "border-blue-300 text-blue-800 dark:text-blue-300"}>
                    {ref.excerpt_type === "verbatim" ? "Verified verbatim text" : "Verified source summary"}
                  </Badge>
                </div>
                <blockquote className="border-l-2 border-muted-foreground/30 pl-3 text-xs italic text-muted-foreground leading-relaxed">“{ref.excerpt}”</blockquote>
                <p className="text-[11px] text-muted-foreground"><strong>Applicability caution:</strong> {ref.why_relevant}</p>
                <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                  <span>Authority: {ref.authority}</span>
                  <Link href={ref.url} target="_blank" rel="noopener noreferrer" className="text-indigo-700 dark:text-indigo-300 hover:underline inline-flex items-center gap-1">
                    Official Kenya Law source <ExternalLink className="h-3 w-3" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>

        {assessment.reviewed_at && (
          <div className="rounded-md bg-muted/40 p-3 text-xs space-y-1">
            <p><strong>Human review recorded:</strong> {assessment.review_status} on {new Date(assessment.reviewed_at).toLocaleString("en-KE", { timeZone: "Africa/Nairobi" })}</p>
            {assessment.corrected_category && <p><strong>Corrected category:</strong> {CATEGORY_LABELS[assessment.corrected_category as CaseCategory]}</p>}
            {assessment.human_review_notes && <p><strong>Reviewer notes:</strong> {assessment.human_review_notes}</p>}
          </div>
        )}

        <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-100 leading-relaxed">
          {assessment.limitations}
        </div>

        {showReviewForm && <ReviewForm assessment={assessment} />}
      </CardContent>
    </Card>
  );
}
