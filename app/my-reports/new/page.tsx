import { AppShell } from "@/components/app-shell";
import { SetupNotice } from "@/components/setup-notice";
import { NewReportForm } from "@/components/cases/new-report-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getSessionProfile } from "@/lib/auth";
import { hasEnvVars } from "@/lib/utils";
import Link from "next/link";

export const dynamic = "force-dynamic";
export default async function NewReportPage() {
  if (!hasEnvVars) return <AppShell><SetupNotice /></AppShell>;
  const { userId } = await getSessionProfile();
  if (!userId) {
    return <AppShell><p className="text-center py-10">Please <Link href="/auth/login" className="underline font-medium">sign in</Link> to submit a report.</p></AppShell>;
  }

  return (
    <AppShell>
      <div className="max-w-4xl mx-auto space-y-6">
        <div>
          <p className="text-sm text-muted-foreground"><Link href="/my-reports" className="hover:underline">← My reports</Link></p>
          <h1 className="text-3xl font-bold tracking-tight mt-2">Submit an incident report</h1>
          <p className="text-muted-foreground mt-1">Reports are private and only visible to you and authorized case-handling staff.</p>
        </div>
        <div className="grid lg:grid-cols-3 gap-6 items-start">
          <div className="lg:col-span-2"><NewReportForm /></div>
          <div className="space-y-4">
            <Card>
              <CardHeader className="pb-3"><CardTitle className="text-base">What happens next?</CardTitle></CardHeader>
              <CardContent className="text-xs text-muted-foreground space-y-2.5">
                <p><strong>1.</strong> You get a unique reference number and confirmation screen.</p>
                <p><strong>2.</strong> An officer or supervisor reviews the report and assigns a responsible case officer.</p>
                <p><strong>3.</strong> Public progress updates appear on your case timeline. Internal officer notes are never shown to you, and your private details are never published publicly.</p>
                <p><strong>4.</strong> If more information is needed, status changes to <em>Awaiting your information</em> and you receive a notification.</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-3"><CardTitle className="text-base">Privacy &amp; honesty</CardTitle></CardHeader>
              <CardContent className="text-xs text-muted-foreground space-y-2">
                <p>Reports involving violence or sexual offences are stored privately; supporting files go into a private storage bucket with audited access.</p>
                <p>Account registration confirms an email login — it does not verify the truth of allegations or identity documents.</p>
                <p>Do not upload other people&apos;s national ID numbers unnecessarily.</p>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
