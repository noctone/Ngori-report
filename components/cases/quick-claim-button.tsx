"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { assignCaseAction } from "@/app/actions";
import { Button } from "@/components/ui/button";

export function QuickClaimButton({ caseId, officerId }: { caseId: string; officerId: string }) {
  const [pending, startTransition] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const router = useRouter();

  return (
    <span className="inline-flex flex-col items-start">
      <Button
        type="button" size="sm" variant="outline" disabled={pending}
        onClick={(e) => {
          e.preventDefault();
          startTransition(async () => {
            const res = await assignCaseAction(caseId, officerId);
            if (res.error) setErr(res.error);
            router.refresh();
          });
        }}
      >{pending ? "…" : "Take case"}</Button>
      {err && <span className="text-[10px] text-red-600 mt-1">{err}</span>}
    </span>
  );
}
