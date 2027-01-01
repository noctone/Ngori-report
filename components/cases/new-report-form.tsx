"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createCaseAction, finalizeNewCaseAction } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CATEGORIES, CATEGORY_LABELS, MAX_FILE_SIZE, ALLOWED_MIME_TYPES, type CaseCategory } from "@/lib/cases/types";
import { CheckCircle2, Copy, Loader2 } from "lucide-react";

const inputClass = "flex min-h-9 w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring";

export function NewReportForm() {
  const router = useRouter();
  const [category, setCategory] = useState<CaseCategory>("theft");
  const [incidentDatetime, setIncidentDatetime] = useState("");
  const [location, setLocation] = useState("");
  const [contactInfo, setContactInfo] = useState("");
  const [description, setDescription] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busyStep, setBusyStep] = useState<string | null>(null);
  const [result, setResult] = useState<{ caseId: string; referenceNumber: string; warning?: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const validateClient = (): string | null => {
    if (location.trim().length < 3) return "Enter the incident location (area, street or landmark).";
    if (description.trim().length < 20) return "Describe the incident in at least 20 characters (what happened, who/what was involved, sequence of events).";
    if (!incidentDatetime) return "Choose the date and time the incident occurred.";
    const dt = new Date(incidentDatetime);
    if (Number.isNaN(dt.getTime()) || dt.getTime() > Date.now() + 5 * 60 * 1000) return "Incident date/time cannot be invalid or in the future.";
    for (const f of files) {
      if (f.size > MAX_FILE_SIZE) return `${f.name} exceeds the 10 MB file size limit.`;
      if (!ALLOWED_MIME_TYPES.includes(f.type as (typeof ALLOWED_MIME_TYPES)[number])) return `${f.name}: only PDF, JPG, PNG or WebP files are allowed.`;
    }
    return null;
  };

  const handleSubmit = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    const invalid = validateClient();
    if (invalid) { setError(invalid); return; }

    try {
      setBusyStep("Creating your case record…");
      const fd = new FormData();
      fd.set("category", category);
      fd.set("description", description.trim());
      fd.set("incident_datetime", incidentDatetime);
      fd.set("location", location.trim());
      fd.set("contact_info", contactInfo.trim());
      fd.set("priority", "medium");
      const created = await createCaseAction(fd);
      if (!created.ok) { setError(created.error); setBusyStep(null); return; }

      const failedUploads: string[] = [];
      for (const file of files) {
        setBusyStep(`Uploading ${file.name}…`);
        const uploadFd = new FormData();
        uploadFd.set("file", file);
        uploadFd.set("classification", "supporting_evidence");
        uploadFd.set("access_level", "reporter_and_staff");
        const res = await fetch(`/api/cases/${created.caseId}/documents`, { method: "POST", body: uploadFd });
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          failedUploads.push(`${file.name} (${body.error ?? "upload failed"})`);
        }
      }

      setBusyStep("Preparing initial advisory assessment…");
      await finalizeNewCaseAction(created.caseId);
      router.refresh();
      setResult({
        caseId: created.caseId,
        referenceNumber: created.referenceNumber,
        warning: failedUploads.length > 0 ? `Case created, but these attachments failed to upload: ${failedUploads.join("; ")}. You can upload them from the case page.` : undefined,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unexpected error submitting report.");
    } finally {
      setBusyStep(null);
    }
  };

  if (result) {
    return (
      <Card className="border-emerald-300 dark:border-emerald-800">
        <CardHeader className="text-center space-y-3">
          <CheckCircle2 className="h-12 w-12 text-emerald-600 mx-auto" />
          <CardTitle className="text-2xl">Report received</CardTitle>
          <CardDescription>Save this reference number. You can use it to track status and public updates.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 p-5 text-center">
            <p className="text-xs uppercase tracking-wider text-muted-foreground mb-2">Case reference number</p>
            <p className="text-2xl sm:text-3xl font-mono font-bold tracking-tight text-emerald-800 dark:text-emerald-200">{result.referenceNumber}</p>
            <Button
              type="button" variant="ghost" size="sm" className="mt-3"
              onClick={async () => { await navigator.clipboard.writeText(result.referenceNumber); setCopied(true); }}
            >
              <Copy className="h-3.5 w-3.5 mr-1.5" /> {copied ? "Copied" : "Copy reference"}
            </Button>
          </div>
          {result.warning && <p className="text-sm text-amber-700 dark:text-amber-300">{result.warning}</p>}
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <Button asChild><Link href={`/cases/${result.caseId}`}>View case &amp; progress</Link></Button>
            <Button asChild variant="outline"><Link href="/my-reports">All my reports</Link></Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  const hints: string[] = [];
  if (location.trim().length < 3) hints.push("Add the specific area, street or landmark.");
  if (description.trim().length < 20) hints.push("Expand the description (at least 20 characters).");
  if (category === "cybercrime" || category === "fraud") hints.push("Include M-Pesa/bank transaction codes or account handles if available.");

  return (
    <Card>
      <CardHeader>
        <CardTitle>Incident details</CardTitle>
        <CardDescription>Required fields are marked with *. Only authorized staff handling your case can view your report.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="category">Incident category *</Label>
              <select id="category" value={category} onChange={(e) => setCategory(e.target.value as CaseCategory)} className={inputClass}>
                {CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>)}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="incident_datetime">Date and time of incident *</Label>
              <Input id="incident_datetime" type="datetime-local" max={new Date(Date.now() + 5 * 60000 - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16)} value={incidentDatetime} onChange={(e) => setIncidentDatetime(e.target.value)} required />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="location">Location of incident *</Label>
            <Input id="location" placeholder="e.g. Near Kencom Stage, Nairobi CBD, Nairobi County" value={location} onChange={(e) => setLocation(e.target.value)} required />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="description">What happened? *</Label>
              <span className="text-xs text-muted-foreground">{description.trim().length} / 20 min chars</span>
            </div>
            <textarea
              id="description" rows={6} required value={description} onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe what happened in your own words: sequence of events, what was lost or damaged, whether force or threats were involved, and any witnesses. Avoid including full national ID numbers here."
              className={`${inputClass} resize-y`}
            />
            {hints.length > 0 && (
              <div className="rounded-md bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 p-3 text-xs text-amber-900 dark:text-amber-200 space-y-1">
                <p className="font-semibold">Helpful details to include before submitting:</p>
                {hints.map((h) => <p key={h}>• {h}</p>)}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="contact_info">Preferred contact information (optional)</Label>
            <Input id="contact_info" placeholder="Phone number or safe way to reach you" value={contactInfo} onChange={(e) => setContactInfo(e.target.value)} />
            <p className="text-xs text-muted-foreground">Only shared with authorized case staff — never shown on public dashboards.</p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="attachments">Attachments (optional — PDF, JPG, PNG, WebP up to 10 MB each)</Label>
            <Input
              id="attachments" type="file" multiple accept=".pdf,image/jpeg,image/png,image/webp"
              onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
            />
            {files.length > 0 && <p className="text-xs text-muted-foreground">{files.length} file(s) selected, stored in a private storage bucket with audited access.</p>}
          </div>

          {error && <p className="text-sm text-red-600 font-medium">{error}</p>}

          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2 border-t">
            <p className="text-xs text-muted-foreground max-w-md">
              Submitting records your account and timestamp. You are submitting a report for review, not making a legal determination.
            </p>
            <Button type="submit" disabled={Boolean(busyStep)} className="w-full sm:w-auto">
              {busyStep ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> {busyStep}</> : "Submit incident report"}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
