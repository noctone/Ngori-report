"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { ALLOWED_MIME_TYPES, DOCUMENT_CLASSIFICATIONS, MAX_FILE_SIZE } from "@/lib/cases/types";

export function DocumentUpload({ caseId, isStaff }: { caseId: string; isStaff: boolean }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [accessLevel, setAccessLevel] = useState("reporter_and_staff");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    const fd = new FormData(e.currentTarget);
    const file = fd.get("file");
    if (!(file instanceof File) || file.size === 0) { setError("Choose a file first."); return; }
    if (file.size > MAX_FILE_SIZE) { setError("File exceeds 10 MB."); return; }
    if (!ALLOWED_MIME_TYPES.includes(file.type as (typeof ALLOWED_MIME_TYPES)[number])) {
      setError("Only PDF, JPEG, PNG or WebP files are allowed."); return;
    }
    if (accessLevel === "reporter_and_staff") fd.set("access_level", "reporter_and_staff");
    else fd.set("access_level", accessLevel);

    setBusy(true);
    try {
      const res = await fetch(`/api/cases/${caseId}/documents`, { method: "POST", body: fd });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) { setError(body.error ?? "Upload failed."); return; }
      setMessage("Document uploaded and logged in the audit trail.");
      formRef.current?.reset();
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setBusy(false);
    }
  };

  const selectClass = "flex h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm";

  return (
    <form ref={formRef} onSubmit={handleSubmit} className="space-y-3 rounded-lg border p-4 bg-muted/20">
      <p className="text-sm font-semibold">Upload additional document</p>
      <div className="grid sm:grid-cols-2 gap-3">
        <div className="space-y-1">
          <Label htmlFor={`classification-${caseId}`} className="text-xs">Classification</Label>
          <select id={`classification-${caseId}`} name="classification" className={selectClass}>
            {DOCUMENT_CLASSIFICATIONS.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
          </select>
        </div>
        <div className="space-y-1">
          <Label htmlFor={`access-${caseId}`} className="text-xs">Access level</Label>
          <select id={`access-${caseId}`} name="access_level" value={accessLevel} onChange={(e) => setAccessLevel(e.target.value)} className={selectClass} disabled={!isStaff}>
            <option value="reporter_and_staff">Visible to reporter &amp; staff</option>
            {isStaff && <option value="staff_only">Staff only (hidden from reporter)</option>}
          </select>
        </div>
      </div>
      <Input type="file" name="file" accept=".pdf,image/jpeg,image/png,image/webp" required />
      {error && <p className="text-xs text-red-600">{error}</p>}
      {message && <p className="text-xs text-emerald-700 dark:text-emerald-400">{message}</p>}
      <Button type="submit" size="sm" disabled={busy}>{busy ? "Uploading…" : "Upload document"}</Button>
    </form>
  );
}
