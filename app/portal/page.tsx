import { redirect } from "next/navigation";
import { getSessionProfile, roleHome } from "@/lib/auth";
import { hasEnvVars } from "@/lib/utils";
import { AppShell } from "@/components/app-shell";
import { SetupNotice } from "@/components/setup-notice";

export const dynamic = "force-dynamic";
export default async function PortalPage() {
  if (!hasEnvVars) return <AppShell><SetupNotice /></AppShell>;
  const { profile } = await getSessionProfile();
  if (!profile) redirect("/auth/login");
  redirect(roleHome(profile.role));
}
