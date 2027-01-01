"use client";

import { useActionState } from "react";
import { setAccountStatusAction, setUserRoleAction, updateHandlingTargetAction, type ActionState } from "@/app/actions";
import { Button } from "@/components/ui/button";
import type { HandlingTarget } from "@/lib/cases/types";
import { CATEGORY_LABELS, type CaseCategory } from "@/lib/cases/types";

export function UserAdminRow({ profile }: { profile: { id: string; name: string; email: string; role: string; account_status: string; verification_status: string } }) {
  const [roleState, roleAction, rolePending] = useActionState<ActionState, FormData>(setUserRoleAction, {});
  const [statusState, statusAction, statusPending] = useActionState<ActionState, FormData>(setAccountStatusAction, {});

  return (
    <tr className="border-b last:border-0 align-top">
      <td className="p-3">
        <p className="font-medium">{profile.name || "—"}</p>
        <p className="text-xs text-muted-foreground">{profile.email}</p>
        {(roleState.error || statusState.error) && <p className="text-xs text-red-600 mt-1">{roleState.error || statusState.error}</p>}
        {(roleState.success || statusState.success) && <p className="text-xs text-emerald-700 mt-1">Saved</p>}
      </td>
      <td className="p-3">
        <form action={roleAction} className="flex items-center gap-2">
          <input type="hidden" name="user_id" value={profile.id} />
          <select name="role" defaultValue={profile.role} className="h-8 rounded-md border border-input bg-transparent px-2 text-xs">
            <option value="reporter">Reporter</option>
            <option value="officer">Officer</option>
            <option value="supervisor">Supervisor</option>
          </select>
          <Button type="submit" size="sm" variant="outline" disabled={rolePending}>{rolePending ? "…" : "Save role"}</Button>
        </form>
      </td>
      <td className="p-3">
        <form action={statusAction} className="flex items-center gap-2 flex-wrap">
          <input type="hidden" name="user_id" value={profile.id} />
          <select name="account_status" defaultValue={profile.account_status} className="h-8 rounded-md border border-input bg-transparent px-2 text-xs">
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
          </select>
          <select name="verification_status" defaultValue={profile.verification_status} className="h-8 rounded-md border border-input bg-transparent px-2 text-xs">
            <option value="unverified">Unverified</option>
            <option value="verified">Verified account</option>
          </select>
          <Button type="submit" size="sm" variant="ghost" disabled={statusPending}>Save</Button>
        </form>
      </td>
    </tr>
  );
}

export function TargetForm({ target }: { target: HandlingTarget }) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(updateHandlingTargetAction, {});
  return (
    <form action={formAction} className="rounded-lg border p-3 space-y-2 text-xs">
      <input type="hidden" name="category" value={target.category} />
      <p className="font-semibold text-sm">{CATEGORY_LABELS[target.category as CaseCategory] ?? target.category}</p>
      <div className="grid grid-cols-2 gap-2">
        <label className="space-y-1 block">
          <span className="text-muted-foreground">Review (hours)</span>
          <input type="number" name="review_due_hours" min={1} defaultValue={target.review_due_hours} required className="w-full h-8 rounded border border-input bg-transparent px-2" />
        </label>
        <label className="space-y-1 block">
          <span className="text-muted-foreground">Resolution (hours)</span>
          <input type="number" name="resolution_due_hours" min={2} defaultValue={target.resolution_due_hours} required className="w-full h-8 rounded border border-input bg-transparent px-2" />
        </label>
      </div>
      {state.error && <p className="text-red-600">{state.error}</p>}
      {state.success && <p className="text-emerald-700">{state.success}</p>}
      <Button type="submit" size="sm" variant="outline" disabled={pending}>{pending ? "Saving…" : "Save target"}</Button>
    </form>
  );
}
