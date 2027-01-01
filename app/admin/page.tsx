import Link from "next/link";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { SetupNotice } from "@/components/setup-notice";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { UserAdminRow, TargetForm } from "@/components/admin/admin-forms";
import { getSessionProfile } from "@/lib/auth";
import { hasEnvVars } from "@/lib/utils";
import { DEFAULT_HANDLING_TARGETS, computeOverdueInfo, formatDateTime, type CaseRow, type HandlingTarget, type Profile, type AuditEvent } from "@/lib/cases/types";

export const dynamic = "force-dynamic";
export default async function AdminPage() {
  if (!hasEnvVars) return <AppShell><SetupNotice /></AppShell>;
  const { supabase, userId, profile } = await getSessionProfile();
  if (!supabase || !userId) return <AppShell><p className="text-center py-12">Please <Link href="/auth/login" className="underline">sign in</Link>.</p></AppShell>;
  if (profile?.role !== "supervisor") redirect(profile?.role === "officer" ? "/officer" : "/my-reports");

  const [profilesRes, casesRes, targetsRes, auditRes] = await Promise.all([
    supabase.from("profiles").select("*").order("created_at", { ascending: false }).limit(200),
    supabase.from("cases").select("*"),
    supabase.from("handling_targets").select("*"),
    supabase.from("audit_events").select("*").order("created_at", { ascending: false }).limit(50),
  ]);

  const users = (profilesRes.data ?? []) as Profile[];
  const cases = (casesRes.data ?? []) as CaseRow[];
  const targets = (targetsRes.data ?? []) as HandlingTarget[];
  const audits = (auditRes.data ?? []) as AuditEvent[];

  const targetMap: Record<string, HandlingTarget> = {};
  for (const t of targets) targetMap[t.category] = t;
  for (const [cat, def] of Object.entries(DEFAULT_HANDLING_TARGETS)) {
    if (!targetMap[cat]) targetMap[cat] = { category: cat as HandlingTarget["category"], ...def };
  }

  const staffUsers = users.filter((u) => u.role === "officer" || u.role === "supervisor");
  const officerNames: Record<string, string> = {};
  for (const u of users) officerNames[u.id] = u.name || u.email;

  const workload = staffUsers.map((s) => {
    const assigned = cases.filter((c) => c.assigned_officer_id === s.id && c.status !== "closed" && c.status !== "referred");
    const overdue = assigned.filter((c) => {
      const t = targetMap[c.category] ?? DEFAULT_HANDLING_TARGETS[c.category];
      return computeOverdueInfo(c.status, c.created_at, t.review_due_hours, t.resolution_due_hours).overdue;
    });
    return { user: s, open: assigned.length, overdue: overdue.length };
  }).sort((a, b) => b.open - a.open);

  return (
    <AppShell>
      <div className="mb-6">
        <p className="text-sm text-muted-foreground"><Link href="/officer" className="hover:underline">← Officer queue</Link></p>
        <h1 className="text-3xl font-bold tracking-tight mt-1">Supervisor administration</h1>
        <p className="text-sm text-muted-foreground">Manage authorized staff roles, workload balance, handling time targets and platform audit records.</p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-8">
        <Card><CardContent className="p-4"><p className="text-2xl font-bold">{users.length}</p><p className="text-xs text-muted-foreground">Registered accounts</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-2xl font-bold">{staffUsers.length}</p><p className="text-xs text-muted-foreground">Officers &amp; supervisors</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-2xl font-bold">{cases.filter((c) => c.status !== "closed" && c.status !== "referred").length}</p><p className="text-xs text-muted-foreground">Open cases total</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-2xl font-bold">{cases.reduce((acc, c) => { const t = targetMap[c.category]; return acc + (computeOverdueInfo(c.status, c.created_at, t.review_due_hours, t.resolution_due_hours).overdue ? 1 : 0); }, 0)}</p><p className="text-xs text-muted-foreground">Overdue open cases</p></CardContent></Card>
      </div>

      <div className="space-y-8">
        <Card>
          <CardHeader><CardTitle>Officer workload &amp; overdue distribution</CardTitle><CardDescription>Active open cases currently assigned to each officer or supervisor.</CardDescription></CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-xs text-muted-foreground border-b text-left"><tr><th className="py-2">Staff member</th><th className="py-2">Role</th><th className="py-2">Open assigned</th><th className="py-2">Overdue</th></tr></thead>
                <tbody className="divide-y">
                  {workload.map(({ user, open, overdue }) => (
                    <tr key={user.id}><td className="py-2.5 font-medium">{user.name || user.email}</td><td className="py-2.5 text-xs capitalize">{user.role}</td><td className="py-2.5">{open}</td><td className={`py-2.5 ${overdue > 0 ? "text-amber-600 font-semibold" : ""}`}>{overdue}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Configurable handling targets</CardTitle><CardDescription>Overdue flags and public dashboard overdue counts use these category-specific hour targets.</CardDescription></CardHeader>
          <CardContent className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {Object.keys(DEFAULT_HANDLING_TARGETS).map((cat) => <TargetForm key={cat} target={targetMap[cat]} />)}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>User accounts &amp; role assignments</CardTitle><CardDescription>New registrations default to Reporter. Promote authorized staff here (changes are audit-logged).</CardDescription></CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-xs text-muted-foreground border-b text-left"><tr><th className="p-3">User</th><th className="p-3">Role</th><th className="p-3">Account status &amp; verification</th></tr></thead>
              <tbody>{users.map((u) => <UserAdminRow key={u.id} profile={u} />)}</tbody>
            </table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Recent platform audit events</CardTitle><CardDescription>Latest 50 attributable actions across the institution.</CardDescription></CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="text-muted-foreground border-b text-left"><tr><th className="py-2 pr-3">Time</th><th className="py-2 pr-3">Actor</th><th className="py-2 pr-3">Action</th><th className="py-2">Target</th></tr></thead>
              <tbody className="divide-y">
                {audits.map((a) => (
                  <tr key={a.id}>
                    <td className="py-2 pr-3 whitespace-nowrap text-muted-foreground">{formatDateTime(a.created_at)}</td>
                    <td className="py-2 pr-3">{a.actor_id ? officerNames[a.actor_id] ?? a.actor_id.slice(0, 8) : "System"}</td>
                    <td className="py-2 pr-3 font-mono">{a.action}</td>
                    <td className="py-2 font-mono">{a.target_id ? a.target_id.slice(0, 8) + "…" : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>
    </AppShell>
  );
}
