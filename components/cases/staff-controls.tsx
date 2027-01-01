"use client";

import { useActionState, useState, useTransition } from "react";
import {
  addInternalNoteAction,
  assignCaseAction,
  closeCaseAction,
  updateStatusAction,
  type ActionState,
} from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  OUTCOME_CATEGORIES, PRIORITIES, PRIORITY_LABELS, STATUSES, STATUS_LABELS,
  type CaseStatus, type Priority,
} from "@/lib/cases/types";

const fieldClass = "flex min-h-9 w-full rounded-md border border-input bg-transparent px-2.5 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";

function Feedback({ state }: { state: ActionState }) {
  if (state.error) return <p className="text-xs text-red-600 font-medium">{state.error}</p>;
  if (state.success) return <p className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">{state.success}</p>;
  return null;
}

export function StatusUpdateForm({ caseId, currentStatus, currentPriority }: { caseId: string; currentStatus: CaseStatus; currentPriority: Priority }) {
  const [state, formAction, isPending] = useActionState<ActionState, FormData>(updateStatusAction, {});
  const defaultNext = currentStatus === "submitted" ? "under_review" : currentStatus;

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="case_id" value={caseId} />
      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1">
          <Label className="text-xs">New status</Label>
          <select name="new_status" defaultValue={defaultNext} className={fieldClass}>
            {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
          </select>
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Priority</Label>
          <select name="priority" defaultValue={currentPriority} className={fieldClass}>
            {PRIORITIES.map((p) => <option key={p} value={p}>{PRIORITY_LABELS[p]}</option>)}
          </select>
        </div>
      </div>
      <div className="space-y-1">
        <Label className="text-xs">Intake / verification decision (optional)</Label>
        <select name="verification_decision" defaultValue="" className={fieldClass}>
          <option value="">No verification change</option>
          <option value="accepted">Accepted for processing</option>
          <option value="requires_information">Requires additional information</option>
          <option value="referred">Referred elsewhere</option>
        </select>
        <p className="text-[11px] text-muted-foreground">Recorded with timestamp and your user ID. Intake review does not prove an allegation true or false.</p>
      </div>
      <div className="space-y-1">
        <Label className="text-xs">Public update for reporter *</Label>
        <textarea name="public_update" rows={3} required placeholder="Clear progress update the reporter will see (never put confidential notes here)." className={fieldClass} />
      </div>
      <Feedback state={state} />
      <Button type="submit" size="sm" disabled={isPending} className="w-full">{isPending ? "Saving…" : "Save status update"}</Button>
    </form>
  );
}

export function InternalNoteForm({ caseId }: { caseId: string }) {
  const [state, formAction, isPending] = useActionState<ActionState, FormData>(addInternalNoteAction, {});
  return (
    <form action={formAction} className="space-y-2">
      <input type="hidden" name="case_id" value={caseId} />
      <Label className="text-xs">Add internal note (staff only)</Label>
      <textarea name="note" rows={3} required placeholder="Confidential investigation note — inaccessible to reporters (enforced in separate DB table)." className={fieldClass} />
      <Feedback state={state} />
      <Button type="submit" variant="secondary" size="sm" disabled={isPending}>{isPending ? "Saving…" : "Save internal note"}</Button>
    </form>
  );
}

export function AssignControl({
  caseId, currentAssigneeId, officers, isSupervisor, userId,
}: {
  caseId: string;
  currentAssigneeId: string | null;
  officers: { id: string; name: string; email: string; role: string }[];
  isSupervisor: boolean;
  userId: string;
}) {
  const [selected, setSelected] = useState(currentAssigneeId ?? officers[0]?.id ?? "");
  const [pending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<ActionState>({});

  const runAssign = (officerId: string) => {
    startTransition(async () => {
      const res = await assignCaseAction(caseId, officerId);
      setFeedback(res);
    });
  };

  return (
    <div className="space-y-2.5">
      {officers.length === 0 && <p className="text-xs text-muted-foreground">No active officers found. Run <code>npm run seed:demo</code> or promote a user in Admin.</p>}
      {isSupervisor && officers.length > 0 && (
        <div className="flex gap-2">
          <select value={selected} onChange={(e) => setSelected(e.target.value)} className={fieldClass} aria-label="Assign officer">
            {officers.map((o) => (
              <option key={o.id} value={o.id}>{o.name || o.email} ({o.role === "supervisor" ? "Supervisor" : "Officer"})</option>
            ))}
          </select>
          <Button type="button" size="sm" disabled={pending || !selected} onClick={() => runAssign(selected)}>Assign</Button>
        </div>
      )}
      {!isSupervisor && currentAssigneeId !== userId && (
        <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => runAssign(userId)}>
          {pending ? "Taking case…" : "Take this case"}
        </Button>
      )}
      {feedback.error && <p className="text-xs text-red-600">{feedback.error}</p>}
      {feedback.success && <p className="text-xs text-emerald-700 dark:text-emerald-400">{feedback.success}</p>}
    </div>
  );
}

export function CloseCaseForm({ caseId }: { caseId: string }) {
  const [state, formAction, isPending] = useActionState<ActionState, FormData>(closeCaseAction, {});
  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="case_id" value={caseId} />
      <div className="space-y-1">
        <Label className="text-xs">Outcome category *</Label>
        <select name="outcome_category" className={fieldClass}>
          {OUTCOME_CATEGORIES.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </div>
      <div className="space-y-1">
        <Label className="text-xs">Official closure reason (recorded in case record) *</Label>
        <textarea name="closure_reason" rows={3} required placeholder="Summarize basis for closure and actions taken." className={fieldClass} />
      </div>
      <div className="space-y-1">
        <Label className="text-xs">Public closure message to reporter *</Label>
        <textarea name="public_update" rows={2} required placeholder="What the reporter sees on their timeline." className={fieldClass} />
      </div>
      <Feedback state={state} />
      <Button type="submit" variant="destructive" size="sm" disabled={isPending} className="w-full">{isPending ? "Closing…" : "Record outcome & close case"}</Button>
    </form>
  );
}
