import { createClient } from "@/lib/supabase/server";
import type { Profile, UserRole } from "@/lib/cases/types";
import { hasEnvVars } from "@/lib/utils";

export async function getSessionProfile(): Promise<{
  supabase: Awaited<ReturnType<typeof createClient>> | null;
  userId: string | null;
  email: string | null;
  profile: Profile | null;
}> {
  if (!hasEnvVars) {
    return { supabase: null, userId: null, email: null, profile: null };
  }
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const claims = claimsData?.claims;
  if (!claims?.sub) {
    return { supabase, userId: null, email: null, profile: null };
  }
  const userId = claims.sub as string;
  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .maybeSingle();

  return {
    supabase,
    userId,
    email: (claims.email as string) ?? null,
    profile: (profile as Profile | null) ?? {
      id: userId,
      name: (claims.email as string)?.split("@")[0] ?? "User",
      email: (claims.email as string) ?? "",
      role: "reporter",
      account_status: "active",
      verification_status: "unverified",
      created_at: new Date().toISOString(),
    },
  };
}

export function roleHome(role: UserRole): string {
  if (role === "supervisor" || role === "officer") return "/officer";
  return "/my-reports";
}
