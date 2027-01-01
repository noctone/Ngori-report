"use client";

import { useActionState } from "react";
import { submitFeedbackAction, type ActionState } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import type { ReporterFeedback } from "@/lib/cases/types";

export function FeedbackForm({ caseId, existing }: { caseId: string; existing: ReporterFeedback | null }) {
  const [state, formAction, isPending] = useActionState<ActionState, FormData>(submitFeedbackAction, {});

  return (
    <form action={formAction} className="space-y-3">
      <input type="hidden" name="case_id" value={caseId} />
      <div className="space-y-1.5">
        <Label htmlFor="rating">Rating of handling process (1–5)</Label>
        <select id="rating" name="rating" defaultValue={String(existing?.rating ?? 4)} className="flex h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm">
          {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} — {["", "Very poor", "Poor", "Fair", "Good", "Excellent"][n]}</option>)}
        </select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="feedback">Feedback on the handling of your report</Label>
        <textarea id="feedback" name="feedback" rows={3} defaultValue={existing?.feedback ?? ""} placeholder="Was communication clear? Were you treated respectfully?" className="flex w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm" />
      </div>
      {state.error && <p className="text-sm text-red-600">{state.error}</p>}
      {state.success && <p className="text-sm text-emerald-700 dark:text-emerald-400">{state.success}</p>}
      <Button type="submit" disabled={isPending} size="sm">{isPending ? "Saving…" : existing ? "Update feedback" : "Submit feedback"}</Button>
    </form>
  );
}
