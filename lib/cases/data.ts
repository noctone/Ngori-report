import { createClient } from "@/lib/supabase/server";
import { hasEnvVars } from "@/lib/utils";
import type { CaseCategory, CaseStatus } from "./types";

export interface PublicStatsBlock {
  total_cases: number;
  open_cases: number;
  closed_cases: number;
  overdue_cases: number;
  avg_first_response_hours: number;
  avg_resolution_hours: number;
  by_category: { category: CaseCategory; count: number; closed: number }[];
  by_status: { status: CaseStatus; count: number }[];
}

export interface PublicStats {
  generated_at: string;
  demo: PublicStatsBlock;
  live: PublicStatsBlock;
}

export async function getPublicStats(): Promise<PublicStats | null> {
  if (!hasEnvVars) return null;
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("get_public_stats");
    if (error || !data) return null;
    return data as PublicStats;
  } catch {
    return null;
  }
}
