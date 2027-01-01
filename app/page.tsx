import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { FileText, BarChart3, Scale, ShieldCheck, Clock, SearchCheck } from "lucide-react";
import { getPublicStats } from "@/lib/cases/data";

export const dynamic = "force-dynamic";
export default async function HomePage() {
  const stats = await getPublicStats();
  const openCount = stats ? stats.demo.open_cases + stats.live.open_cases : null;

  return (
    <AppShell>
      <section className="py-8 md:py-14 grid lg:grid-cols-3 gap-8 items-start">
        <div className="lg:col-span-2 space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200">
            <ShieldCheck className="h-3.5 w-3.5" /> Kenya incident reporting &amp; public accountability prototype
          </div>
          <h1 className="text-3xl sm:text-4xl md:text-5xl font-bold tracking-tight leading-tight">
            Report an incident. Track every action. Hold institutions accountable.
          </h1>
          <p className="text-base sm:text-lg text-muted-foreground max-w-2xl leading-relaxed">
            Ngori Report gives citizens a unique case reference, a private case record with timestamped public progress updates, and clear visibility into how reports are reviewed, assigned, investigated and closed — without exposing confidential details to the public.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Button asChild size="lg"><Link href="/my-reports/new"><FileText className="h-4 w-4 mr-2" /> Submit a report</Link></Button>
            <Button asChild size="lg" variant="outline"><Link href="/my-reports">Track my reports</Link></Button>
            <Button asChild size="lg" variant="ghost"><Link href="/transparency">Public statistics</Link></Button>
          </div>
          <p className="text-xs text-muted-foreground">
            MVP scope: individual private reporting and case accountability. Identity verification, allegation verification and evidence authenticity are separate processes.
          </p>
        </div>

        <Card className="border-emerald-200 dark:border-emerald-900 bg-emerald-50/30 dark:bg-emerald-950/10">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg"><BarChart3 className="h-5 w-5" /> Accountability snapshot</CardTitle>
            <CardDescription>Aggregate figures only — no individual case files are ever published.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {stats ? (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-lg border bg-background p-3">
                    <p className="text-2xl font-bold">{stats.demo.total_cases + stats.live.total_cases}</p>
                    <p className="text-xs text-muted-foreground">Total cases (live + demo)</p>
                  </div>
                  <div className="rounded-lg border bg-background p-3">
                    <p className="text-2xl font-bold">{openCount}</p>
                    <p className="text-xs text-muted-foreground">Currently open</p>
                  </div>
                </div>
                <Button asChild variant="outline" size="sm" className="w-full"><Link href="/transparency">View full transparency dashboard →</Link></Button>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">Public aggregate statistics will appear once the Supabase migration has been applied and environment variables are configured.</p>
            )}
          </CardContent>
        </Card>
      </section>

      <section className="py-8 grid md:grid-cols-3 gap-6">
        <Card>
          <CardHeader><FileText className="h-6 w-6 text-emerald-700 dark:text-emerald-400 mb-2" /><CardTitle>1. Structured submission</CardTitle></CardHeader>
          <CardContent className="text-sm text-muted-foreground space-y-2">
            <p>Record category, date/time, location and details, with optional photos or documents stored privately.</p>
            <p>Receive a unique reference number (e.g. <code>NGR-2027-000001</code>) that persists across sessions.</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><SearchCheck className="h-6 w-6 text-emerald-700 dark:text-emerald-400 mb-2" /><CardTitle>2. Reviewed &amp; assigned</CardTitle></CardHeader>
          <CardContent className="text-sm text-muted-foreground space-y-2">
            <p>Officers review submissions, request additional information, and supervisors assign responsible officers.</p>
            <p>AI suggestions are advisory only and cite verified Kenyan legal sources — never unreviewed verdicts.</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><Clock className="h-6 w-6 text-emerald-700 dark:text-emerald-400 mb-2" /><CardTitle>3. Traceable progress</CardTitle></CardHeader>
          <CardContent className="text-sm text-muted-foreground space-y-2">
            <p>Every status change, assignment, document access and closure is timestamped and attributed in an audit trail.</p>
            <p>Overdue cases are flagged against configurable handling targets; you can leave closure feedback.</p>
          </CardContent>
        </Card>
      </section>

      <section className="mt-8 rounded-xl border bg-muted/40 p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <Scale className="h-6 w-6 text-muted-foreground shrink-0 mt-1" />
          <div className="space-y-1">
            <h2 className="font-semibold">Case officers and supervisors</h2>
            <p className="text-sm text-muted-foreground">Authorized staff sign in to review the case queue, run source-grounded legal analysis, record action notes and close cases with outcomes.</p>
          </div>
        </div>
        <Button asChild variant="secondary"><Link href="/auth/login">Staff &amp; citizen sign in →</Link></Button>
      </section>
    </AppShell>
  );
}
