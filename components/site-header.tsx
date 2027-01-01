import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ThemeSwitcher } from "@/components/theme-switcher";
import { LogoutButton } from "@/components/logout-button";
import { getSessionProfile, roleHome } from "@/lib/auth";

export async function SiteHeader() {
  const { profile } = await getSessionProfile();
  const isStaff = profile?.role === "officer" || profile?.role === "supervisor";

  return (
    <header className="border-b bg-background/95 backdrop-blur sticky top-0 z-20">
      <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-2 font-bold text-lg tracking-tight shrink-0">
          <ShieldCheck className="h-6 w-6 text-emerald-700 dark:text-emerald-400" />
          <span>Ngori Report</span>
        </Link>

        <nav className="hidden md:flex items-center gap-5 text-sm text-muted-foreground">
          <Link href="/transparency" className="hover:text-foreground transition-colors">Public dashboard</Link>
          {profile && isStaff && (
            <Link href="/officer" className="hover:text-foreground transition-colors">Officer queue</Link>
          )}
          {profile && profile.role === "supervisor" && (
            <Link href="/admin" className="hover:text-foreground transition-colors">Admin</Link>
          )}
          {profile && (
            <Link href={roleHome(profile.role)} className="hover:text-foreground transition-colors">My workspace</Link>
          )}
          {profile && (
            <Link href="/my-reports/new" className="hover:text-foreground transition-colors">New report</Link>
          )}
        </nav>

        <div className="flex items-center gap-2">
          <ThemeSwitcher />
          {profile ? (
            <div className="flex items-center gap-2">
              <span className="hidden lg:inline text-xs text-muted-foreground max-w-[180px] truncate">{profile.email}</span>
              <LogoutButton />
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Button asChild variant="ghost" size="sm"><Link href="/auth/login">Sign in</Link></Button>
              <Button asChild size="sm"><Link href="/auth/sign-up">Register</Link></Button>
            </div>
          )}
        </div>
      </div>
      {profile && (
        <nav className="md:hidden border-t px-4 py-2 flex flex-wrap gap-4 text-xs text-muted-foreground">
          <Link href="/transparency" className="hover:text-foreground">Public dashboard</Link>
          {isStaff && <Link href="/officer" className="hover:text-foreground">Officer queue</Link>}
          {profile.role === "supervisor" && <Link href="/admin" className="hover:text-foreground">Admin</Link>}
          <Link href={roleHome(profile.role)} className="hover:text-foreground">My workspace</Link>
          <Link href="/my-reports/new" className="hover:text-foreground">New report</Link>
        </nav>
      )}
    </header>
  );
}
