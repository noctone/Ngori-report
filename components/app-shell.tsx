import { SiteHeader } from "./site-header";
import { SiteFooter } from "./site-footer";
import { EmergencyBanner } from "./emergency-banner";

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-svh flex flex-col bg-background text-foreground">
      <SiteHeader />
      <EmergencyBanner />
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 py-8">{children}</main>
      <SiteFooter />
    </div>
  );
}
