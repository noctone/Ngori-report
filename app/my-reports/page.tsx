import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { SetupNotice } from "@/components/setup-notice";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { StatusBadge } from "@/components/status-badge";
import { markNotificationReadAction } from "@/app/actions";
import { getSessionProfile } from "@/lib/auth";
import { hasEnvVars } from "@/lib/utils";
import { CATEGORY_LABELS, DEFAULT_HANDLING_TARGETS, STATUS_LABELS, computeOverdueInfo, formatDateTime, type CaseRow, type NotificationRow } from "@/lib/cases/types";

export const dynamic = "force-dynamic";
export default async function MyReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  if (!hasEnvVars) return <AppShell><SetupNotice /></AppShell>;
  const { supabase, userId, profile } = await getSessionProfile();
  if (!supabase || !userId) {
    return <AppShell><p>Please <Link className="underline" href="/auth/login">sign in</Link> to view your reports.</p></AppShell>;
  }

  const { status: filterStatus } = await searchParams;
  const { data: allCasesData } = await supabase
    .from("cases")
    .select("*")
    .eq("reporter_id", userId)
    .order("created_at", { ascending: false });
  const allCases = (allCasesData ?? []) as CaseRow[];
  const cases = filterStatus ? allCases.filter((c) => c.status === filterStatus) : allCases;

  const { data: notificationsData } = await supabase
    .from("notifications")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(12);
  const notifications = (notificationsData ?? []) as NotificationRow[];
  const unreadCount = notifications.filter((n) => !n.read_at).length;

  return (
    <AppShell>
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">My incident reports</h1>
          <p className="text-sm text-muted-foreground mt-1">Signed in as {profile?.email ?? "reporter"} — you can only see cases linked to your account.</p>
        </div>
        <Button asChild><Link href="/my-reports/new">+ Submit new report</Link></Button>
      </div>

      <div className="grid lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-2 space-y-4">
          <div className="flex flex-wrap gap-2 text-xs">
            <Link href="/my-reports" className={`px-3 py-1.5 rounded-full border ${!filterStatus ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}>All ({allCases.length})</Link>
            {Object.entries(STATUS_LABELS).map(([key, label]) => (
              <Link key={key} href={`/my-reports?status=${key}`} className={`px-3 py-1.5 rounded-full border ${filterStatus === key ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}>{label}</Link>
            ))}
          </div>

          {cases.length === 0 ? (
            <Card><CardContent className="py-10 text-center text-muted-foreground text-sm">
              {allCases.length === 0 ? "You have not submitted any incident reports yet." : "No cases match this status filter."}
              <div className="mt-4"><Button asChild size="sm"><Link href="/my-reports/new">Create your first report</Link></Button></div>
            </CardContent></Card>
          ) : (
            cases.map((c) => {
              const target = DEFAULT_HANDLING_TARGETS[c.category];
              const overdue = computeOverdueInfo(c.status, c.created_at, target.review_due_hours, target.resolution_due_hours);
              return (
                <Link key={c.id} href={`/cases/${c.id}`} className="block group">
                  <Card className="group-hover:border-emerald-500/60 transition-colors">
                    <CardContent className="p-5 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono font-semibold text-sm">{c.reference_number}</span>
                        <div className="flex items-center gap-2">
                          {overdue.overdue && <span className="text-xs font-medium text-amber-700 dark:text-amber-400">● Overdue target</span>}
                          <StatusBadge status={c.status} />
                        </div>
                      </div>
                      <p className="font-medium">{CATEGORY_LABELS[c.category]}</p>
                      <p className="text-sm text-muted-foreground line-clamp-2">{c.description}</p>
                      <p className="text-xs text-muted-foreground pt-1">Location: {c.location} · Submitted {formatDateTime(c.created_at)}</p>
                    </CardContent>
                  </Card>
                </Link>
              );
            })
          )}
        </div>

        <Card>
          <div className="p-5 border-b flex items-center justify-between">
            <h2 className="font-semibold">Notifications</h2>
            {unreadCount > 0 && <span className="text-xs rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-100 px-2 py-0.5">{unreadCount} new</span>}
          </div>
          <div className="divide-y">
            {notifications.length === 0 ? (
              <p className="p-5 text-sm text-muted-foreground">No status notifications yet. You will be notified here when your case status changes or closes.</p>
            ) : (
              notifications.map((n) => (
                <div key={n.id} className={`p-4 space-y-1.5 text-sm ${!n.read_at ? "bg-emerald-50/50 dark:bg-emerald-950/20" : ""}`}>
                  <div className="flex justify-between gap-2">
                    <p className="font-medium text-xs">{n.title}</p>
                    {!n.read_at && (
                      <form action={markNotificationReadAction}>
                        <input type="hidden" name="notification_id" value={n.id} />
                        <button className="text-[11px] text-muted-foreground underline" type="submit">Mark read</button>
                      </form>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">{n.body}</p>
                  {n.case_id && <Link href={`/cases/${n.case_id}`} className="text-xs text-emerald-700 dark:text-emerald-400 hover:underline">Open case →</Link>}
                  <p className="text-[10px] text-muted-foreground">{formatDateTime(n.created_at)}</p>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>
    </AppShell>
  );
}
