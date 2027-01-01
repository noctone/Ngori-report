import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function SetupNotice() {
  return (
    <div className="max-w-3xl mx-auto px-4 py-12">
      <Card>
        <CardHeader>
          <CardTitle>Supabase environment variables are required</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-muted-foreground">
          <p>
            Ngori Report uses Supabase for authentication, row-level security and private document storage. The deployment is running, but the database connection keys are not set.
          </p>
          <ol className="list-decimal pl-5 space-y-2">
            <li>Create a Supabase project and run the SQL in <code className="text-foreground">supabase/migrations/202701010001_ngori_mvp.sql</code> in the SQL Editor (or use <code className="text-foreground">supabase db push</code>).</li>
            <li>In Vercel (or <code className="text-foreground">.env.local</code>), set <code className="text-foreground">NEXT_PUBLIC_SUPABASE_URL</code> and <code className="text-foreground">NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code> for Production.</li>
            <li>Redeploy the application, then optionally run <code className="text-foreground">npm run seed:demo</code> to create demo users and synthetic cases.</li>
          </ol>
        </CardContent>
      </Card>
    </div>
  );
}
