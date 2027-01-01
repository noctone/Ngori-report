import Link from "next/link";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { SetupNotice } from "@/components/setup-notice";
import { StatusBadge } from "@/components/status-badge";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { QuickClaimButton } from "@/components/cases/quick-claim-button";
import { getSessionProfile } from "@/lib/auth";
import { hasEnvVars } from "@/lib/utils";
import {
  CATEGORY_LABELS, DEFAULT_HANDLING_TARGETS, PRIORITY_LABELS, computeOverdueInfo, formatDateTime,
  type CaseCategory, type CaseRow,
} from "@/lib/cases/types";

export const dynamic = "force-dynamic";
export default async function OfficerQueuePage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string }>;
}) {
  if (!hasEnvVars) return <AppShell><SetupNotice /></AppShell>;
  const { supabase, userId, profile } = await getSessionProfile();
  if (!supabase || !userId) return <AppShell><p className="text-center py-12">Please <Link href="/auth/login" className="underline">sign in</Link>.</p></AppShell>;
  if (profile?.role !== "officer" && profile?.role !== "supervisor") redirect("/my-reports");

  const isSupervisor = profile.role === "supervisor";
  const { view } = await searchParams;
  const currentView = view ?? "all";

  const [{ data: casesData }, { data: targetsData }, { data: profilesData }] = await Promise.all([
    supabase.from("cases").select("*").order("created_at", { ascending: false }).limit(300),
    supabase.from("handling_targets").select("category, review_due_hours, resolution_due_hours"),
    supabase.from("profiles").select("id, name, email, role").in("role", ["officer", "supervisor"]),
  ]);

  // RLS already restricts officers to unassigned + assigned-to-them cases.
  const allCases = (casesData ?? []) as CaseRow[];
  const targetMap: Record<string, { review_due_hours: number; resolution_due_hours: number }> = {};
  for (const t of (targetsData ?? []) as { category: string; review_due_hours: number; resolution_due_hours: number }[]) {
    targetMap[t.category] = { review_due_hours: t.review_due_hours, resolution_due_hours: t.resolution_due_hours };
  }
  const officerNames: Record<string, string> = {};
  for (const p of (profilesData ?? []) as { id: string; name: string; email: string }[]) {
    officerNames[p.id] = p.name || p.email;
  }

  const enriched = allCases.map((c) => {
    const t = targetMap[c.category] ?? DEFAULT_HANDLING_TARGETS[c.category];
    return { c, overdue: computeOverdueInfo(c.status, c.created_at, t.review_due_hours, t.resolution_due_hours) };
  });

  const unassignedCount = allCases.filter((c) => !c.assigned_officer_id && c.status !== "closed").length;
  const mineCount = allCases.filter((c) => c.assigned_officer_id === userId && c.status !== "closed").length;
  const overdueCount = enriched.filter((e) => e.overdue.overdue).length;
  const awaitingCount = allCases.filter((c) => c.status === "awaiting_information").length;

  const filtered = enriched.filter(({ c, overdue }) => {
    if (currentView === "unassigned") return !c.assigned_officer_id && c.status !== "closed";
    if (currentView === "mine") return c.assigned_officer_id === userId;
    if (currentView === "overdue") return overdue.overdue;
    if (currentView === "awaiting_information") return c.status === "awaiting_information";
    if (currentView === "closed") return c.status === "closed" || c.status === "referred";
    return true;
  });

  const tabs = [
    { key: "all", label: `All accessible (${allCases.length})` },
    { key: "unassigned", label: `Unassigned (${unassignedCount})` },
    { key: "mine", label: `Assigned to me (${mineCount})` },
    { key: "overdue", label: `Overdue (${overdueCount})` },
    { key: "awaiting_information", label: `Awaiting info (${awaitingCount})` },
    { key: "closed", label: "Closed / referred" },
  ];

  return (
    <AppShell>
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">{isSupervisor ? "Supervisor case queue" : "Officer case queue"}</h1>
          <p className="text-sm text-muted-foreground mt-1">
            {isSupervisor ? "All institutional cases (supervisor privileges). Assign officers and monitor overdue reviews." : "Unassigned triage queue plus cases assigned to you. Open a case to record updates."}
          </p>
        </div>
        {isSupervisor && <Button asChild variant="outline"><Link href="/admin">Supervisor admin →</Link></Button>}
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        <Card><CardContent className="p-4"><p className="text-2xl font-bold">{unassignedCount}</p><p className="text-xs text-muted-foreground">Unassigned open cases</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-2xl font-bold">{mineCount}</p><p className="text-xs text-muted-foreground">Assigned to my workload</p></CardContent></Card>
        <Card><CardContent className={`p-4 ${overdueCount > 0 ? "border-amber-400" : ""}`}><p className={`text-2xl font-bold ${overdueCount > 0 ? "text-amber-600" : ""}`}>{overdueCount}</p><p className="text-xs text-muted-foreground">Overdue handling targets</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-2xl font-bold">{awaitingCount}</p><p className="text-xs text-muted-foreground">Awaiting reporter info</p></CardContent></Card>
      </div>

      <div className="flex flex-wrap gap-2 text-xs mb-4">
        {tabs.map((t) => (
          <Link key={t.key} href={t.key === "all" ? "/officer" : `/officer?view=${t.key}`} className={`px-3 py-1.5 rounded-full border ${currentView === t.key ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}>
            {t.label}
          </Link>
        ))}
      </div>

      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-xs text-muted-foreground border-b">
              <tr>
                <th className="text-left font-medium p-3">Reference / category</th>
                <th className="text-left font-medium p-3">Status</th>
                <th className="text-left font-medium p-3">Priority</th>
                <th className="text-left font-medium p-3">Assigned to</th>
                <th className="text-left font-medium p-3">Submitted</th>
                <th className="text-right font-medium p-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {filtered.length === 0 ? (
                <tr><td colSpan={6} className="p-8 text-center text-muted-foreground text-sm">No cases match this queue view.</td></tr>
              ) : (
                filtered.map(({ c, overdue }) => (
                  <tr key={c.id} className="hover:bg-muted/30 align-top">
                    <td className="p-3">
                      <Link href={`/cases/${c.id}`} className="font-mono font-semibold text-xs text-emerald-700 dark:text-emerald-400 hover:underline">{c.reference_number}</Link>
                      <p className="font-medium text-xs mt-0.5">{CATEGORY_LABELS[c.category as CaseCategory]}</p>
                      <p className="text-[11px] text-muted-foreground max-w-[220px] truncate">{c.location}{c.is_demo ? " · demo" : ""}</p>
                    </td>
                    <td className="p-3 space-y-1">
                      <StatusBadge status={c.status} />
                      {overdue.overdue && <p className="text-[11px] text-amber-700 dark:text-amber-400 font-medium">Overdue target</p>}
                    </td>
                    <td className="p-3 text-xs">{PRIORITY_LABELS[c.priority]}</td>
                    <td className="p-3 text-xs">{c.assigned_officer_id ? officerNames[c.assigned_officer_id] ?? "Officer" : <span className="text-amber-700 dark:text-amber-400 font-medium">Unassigned</span>}</td>
                    <td className="p-3 text-xs text-muted-foreground whitespace-nowrap">{formatDateTime(c.created_at)}</td>
                    <td className="p-3 text-right whitespace-nowrap space-x-2">
                      {!c.assigned_officer_id && roleCanClaim(profile.role) && c.status !== "closed" && <QuickClaimButton caseId={c.id} officerId={userId} />}
                      <Button asChild size="sm" variant="ghost"><Link href={`/cases/${c.id}`}>Open →</Link></Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </AppShell>
  );
}

function roleCanClaim(role: string | undefined) {
  return role === "officer";
}
