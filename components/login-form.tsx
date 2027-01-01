"use client";

import { cn } from "@/lib/utils";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

export const DEMO_PASSWORD = "NgoriDemo!2027";
export const DEMO_ACCOUNTS = [
  { label: "Citizen / Reporter", email: "citizen.demo@example.com", target: "/my-reports" },
  { label: "Case Officer", email: "officer.demo@example.com", target: "/officer" },
  { label: "Supervisor", email: "supervisor.demo@example.com", target: "/officer" },
] as const;

export function LoginForm({
  className,
  next,
  ...props
}: React.ComponentPropsWithoutRef<"div"> & { next?: string }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const router = useRouter();

  const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : null;

  const finishLogin = async (fallbackEmail?: string) => {
    const supabase = createClient();
    const { data: claimsData } = await supabase.auth.getClaims();
    const uid = claimsData?.claims?.sub;
    let destination = safeNext;
    if (uid) {
      const { data: prof } = await supabase.from("profiles").select("role").eq("id", uid).maybeSingle();
      if (!destination) {
        destination = prof?.role === "officer" || prof?.role === "supervisor" ? "/officer" : "/my-reports";
      }
    } else if (!destination) {
      destination = "/portal";
    }
    void fallbackEmail;
    router.push(destination);
    router.refresh();
  };

  const handleLogin = async (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    const supabase = createClient();
    setIsLoading(true);
    setError(null);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      await finishLogin();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "An error occurred");
      setIsLoading(false);
    }
  };

  const handleDemoLogin = async (demoEmail: string) => {
    const supabase = createClient();
    setIsLoading(true);
    setError(null);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: demoEmail,
        password: DEMO_PASSWORD,
      });
      if (error) throw error;
      setEmail(demoEmail);
      setPassword(DEMO_PASSWORD);
      await finishLogin(demoEmail);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Demo sign-in failed. Has the seed script been run?");
      setIsLoading(false);
    }
  };

  return (
    <div className={cn("flex flex-col gap-6", className)} {...props}>
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl">Sign in to Ngori Report</CardTitle>
          <CardDescription>Reporters track their cases; officers and supervisors manage case handling.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleLogin}>
            <div className="flex flex-col gap-6">
              <div className="grid gap-2">
                <Label htmlFor="email">Email</Label>
                <Input id="email" type="email" placeholder="you@example.com" required value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
              <div className="grid gap-2">
                <div className="flex items-center">
                  <Label htmlFor="password">Password</Label>
                  <Link href="/auth/forgot-password" className="ml-auto inline-block text-sm underline-offset-4 hover:underline">Forgot your password?</Link>
                </div>
                <Input id="password" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} />
              </div>
              {error && <p className="text-sm text-red-500">{error}</p>}
              <Button type="submit" className="w-full" disabled={isLoading}>
                {isLoading ? "Signing in…" : "Sign in"}
              </Button>
            </div>
            <div className="mt-4 text-center text-sm">
              Need a reporter account? <Link href="/auth/sign-up" className="underline underline-offset-4">Sign up</Link>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card className="border-emerald-200 dark:border-emerald-900 bg-emerald-50/40 dark:bg-emerald-950/20">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Hackathon demo accounts</CardTitle>
          <CardDescription className="text-xs">One-click sign-in after running <code>npm run seed:demo</code> (password auto-filled).</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          {DEMO_ACCOUNTS.map((acc) => (
            <Button key={acc.email} type="button" variant="outline" size="sm" disabled={isLoading} onClick={() => handleDemoLogin(acc.email)} className="justify-between">
              <span>{acc.label}</span>
              <span className="text-xs text-muted-foreground font-normal">Demo login →</span>
            </Button>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
