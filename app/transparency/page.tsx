import { AppShell } from "@/components/app-shell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { getPublicStats, type PublicStatsBlock } from "@/lib/cases/data";
import { CATEGORY_LABELS, STATUS_LABELS, type CaseCategory, type CaseStatus } from "@/lib/cases/types";

export const dynamic = "force-dynamic";
function StatsBlockView({ block, title, description, badge }: { block: PublicStatsBlock; title: string; description: string; badge: React.ReactNode }) {
  const maxCat = Math.max(1, ...block.by_category.map((c) => c.count));
  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-xl">{title}</CardTitle>
          {badge}
        </div>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="rounded-lg border p-3"><p className="text-2xl font-bold">{block.total_cases}</p><p className="text-xs text-muted-foreground">Total submitted</p></div>
          <div className="rounded-lg border p-3"><p className="text-2xl font-bold">{block.open_cases}</p><p className="text-xs text-muted-foreground">Open cases</p></div>
          <div className="rounded-lg border p-3"><p className="text-2xl font-bold">{block.closed_cases}</p><p className="text-xs text-muted-foreground">Closed cases</p></div>
          <div className="rounded-lg border p-3"><p className={`text-2xl font-bold ${block.overdue_cases > 0 ? "text-amber-600" : ""}`}>{block.overdue_cases}</p><p className="text-xs text-muted-foreground">Overdue open cases</p></div>
          <div className="rounded-lg border p-3"><p className="text-2xl font-bold">{block.avg_first_response_hours}h</p><p className="text-xs text-muted-foreground">Avg first response</p></div>
          <div className="rounded-lg border p-3"><p className="text-2xl font-bold">{block.avg_resolution_hours}h</p><p className="text-xs text-muted-foreground">Avg resolution time</p></div>
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          <div>
            <h3 className="text-sm font-semibold mb-3">Cases by category</h3>
            {block.by_category.length === 0 ? (
              <p className="text-sm text-muted-foreground">No cases in this dataset yet.</p>
            ) : (
              <div className="space-y-2.5">
                {block.by_category.map((row) => (
                  <div key={row.category} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span>{CATEGORY_LABELS[row.category as CaseCategory] ?? row.category}</span>
                      <span className="text-muted-foreground">{row.count} ({row.closed} closed)</span>
                    </div>
                    <div className="h-2 rounded-full bg-muted overflow-hidden">
                      <div className="h-full bg-emerald-600 rounded-full" style={{ width: `${Math.max(4, (row.count / maxCat) * 100)}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div>
            <h3 className="text-sm font-semibold mb-3">Cases by status</h3>
            {block.by_status.length === 0 ? (
              <p className="text-sm text-muted-foreground">No status data available.</p>
            ) : (
              <div className="space-y-2">
                {block.by_status.map((row) => (
                  <div key={row.status} className="flex items-center justify-between text-sm border-b pb-2 last:border-0">
                    <span className="text-muted-foreground">{STATUS_LABELS[row.status as CaseStatus] ?? row.status}</span>
                    <span className="font-semibold">{row.count}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export default async function TransparencyPage() {
  const stats = await getPublicStats();

  return (
    <AppShell>
      <div className="space-y-6 mb-8">
        <Badge variant="outline">Public accountability dashboard</Badge>
        <h1 className="text-3xl font-bold tracking-tight">Aggregate institutional accountability</h1>
        <p className="text-muted-foreground max-w-3xl">
          This dashboard displays aggregate statistics only. Individual case descriptions, locations, reporter identities, internal notes and raw evidence are never exposed publicly.
        </p>
      </div>

      {!stats ? (
        <Card>
          <CardHeader><CardTitle>Statistics not available yet</CardTitle></CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            Configure <code>NEXT_PUBLIC_SUPABASE_URL</code> and <code>NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code>, apply the SQL migration in <code>supabase/migrations</code>, and ensure the <code>get_public_stats</code> function is installed. Once ready, aggregates appear here automatically.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-8">
          <StatsBlockView
            block={stats.demo}
            title="Synthetic demonstration data"
            description="Simulated cases seeded for demonstrations and testing. Not real citizen reports."
            badge={<Badge variant="secondary" className="bg-blue-100 text-blue-900 dark:bg-blue-950 dark:text-blue-200">Synthetic demo data</Badge>}
          />
          <StatsBlockView
            block={stats.live}
            title="Live operational submissions"
            description="Real submissions entered through the application on this deployment (excluding flagged demo records)."
            badge={<Badge variant="secondary" className="bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200">Live data</Badge>}
          />

          <Card className="bg-muted/30">
            <CardHeader><CardTitle className="text-base">How every metric is calculated</CardTitle></CardHeader>
            <CardContent className="text-sm text-muted-foreground space-y-1.5">
              <p>• <strong>Open cases:</strong> status is not Closed or Referred. <strong>Closed cases:</strong> status is Closed with a recorded outcome.</p>
              <p>• <strong>Overdue cases:</strong> open cases exceeding their category review target (hours from submission while in Submitted or Under review) or resolution target (total hours since submission), based on supervisor-configurable handling targets.</p>
              <p>• <strong>Average first response:</strong> mean hours from submission timestamp to the first officer/supervisor status change, among cases with a staff response.</p>
              <p>• <strong>Average resolution time:</strong> mean hours from submission timestamp to closure/referral timestamp, among cases with a recorded closure timestamp.</p>
              <p className="pt-2 text-xs">Generated at {new Date(stats.generated_at).toLocaleString("en-KE", { timeZone: "Africa/Nairobi" })} (EAT).</p>
            </CardContent>
          </Card>
        </div>
      )}
    </AppShell>
  );
}
