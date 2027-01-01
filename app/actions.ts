"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSessionProfile } from "@/lib/auth";
import { generateCaseAssessment } from "@/lib/ai/analysis";
import {
  CATEGORIES,
  DEFAULT_HANDLING_TARGETS,
  PRIORITIES,
  STATUSES,
  type CaseCategory,
  type CaseRow,
  type CaseStatus,
  type HandlingTarget,
} from "@/lib/cases/types";

export type ActionState = {
  error?: string;
  success?: string;
};

type SupabaseServer = Awaited<ReturnType<typeof createClient>>;

async function requireUser() {
  const ctx = await getSessionProfile();
  if (!ctx.supabase || !ctx.userId) {
    redirect("/auth/login");
  }
  return ctx as typeof ctx & { supabase: SupabaseServer; userId: string };
}

async function runAssessmentForCase(supabase: SupabaseServer, caseId: string) {
  const { data: caseData, error: caseErr } = await supabase
    .from("cases")
    .select("*")
    .eq("id", caseId)
    .maybeSingle();
  if (caseErr || !caseData) throw new Error(caseErr?.message ?? "Case not found");

  const c = caseData as CaseRow;
  const [{ data: history }, { count: docCount }, { data: targetRow }] = await Promise.all([
    supabase
      .from("case_status_history")
      .select("new_status, public_update, created_at")
      .eq("case_id", caseId)
      .order("created_at", { ascending: true }),
    supabase.from("case_documents").select("*", { count: "exact", head: true }).eq("case_id", caseId),
    supabase.from("handling_targets").select("review_due_hours, resolution_due_hours").eq("category", c.category).maybeSingle(),
  ]);

  const payload = generateCaseAssessment({
    category: c.category,
    description: c.description,
    incidentDatetime: c.incident_datetime,
    location: c.location,
    createdAt: c.created_at,
    status: c.status,
    documentCount: docCount ?? 0,
    statusHistory: ((history ?? []) as { new_status: string; public_update: string; created_at: string }[]).map((h) => ({
      newStatus: h.new_status,
      publicUpdate: h.public_update,
      createdAt: h.created_at,
    })),
    handlingTarget: (targetRow as Pick<HandlingTarget, "review_due_hours" | "resolution_due_hours"> | null) ?? DEFAULT_HANDLING_TARGETS[c.category],
  });

  const { error: saveErr } = await supabase.rpc("save_ai_assessment", {
    p_case_id: caseId,
    p_payload: payload,
  });
  if (saveErr) throw new Error(saveErr.message);
}

export async function createCaseAction(
  formData: FormData,
): Promise<{ ok: true; caseId: string; referenceNumber: string } | { ok: false; error: string }> {
  try {
    const { supabase } = await requireUser();
    const category = String(formData.get("category") ?? "") as CaseCategory;
    const description = String(formData.get("description") ?? "").trim();
    const incidentDatetime = String(formData.get("incident_datetime") ?? "");
    const location = String(formData.get("location") ?? "").trim();
    const contactInfo = String(formData.get("contact_info") ?? "").trim();
    const priority = String(formData.get("priority") ?? "medium");

    if (!CATEGORIES.includes(category)) return { ok: false, error: "Select a valid incident category." };
    if (description.length < 20) return { ok: false, error: "Please describe what happened in at least 20 characters." };
    if (location.length < 3) return { ok: false, error: "Provide the incident location (area, street or landmark)." };
    const dt = new Date(incidentDatetime);
    if (!incidentDatetime || Number.isNaN(dt.getTime())) return { ok: false, error: "Provide a valid incident date and time." };
    if (dt.getTime() > Date.now() + 5 * 60 * 1000) return { ok: false, error: "Incident date and time cannot be in the future." };

    const { data, error } = await supabase.rpc("create_case", {
      p_category: category,
      p_description: description,
      p_incident_datetime: dt.toISOString(),
      p_location: location,
      p_contact_info: contactInfo || null,
      p_priority: PRIORITIES.includes(priority as (typeof PRIORITIES)[number]) ? priority : "medium",
      p_is_demo: false,
    });
    if (error) return { ok: false, error: error.message };

    const result = data as { id: string; reference_number: string };
    return { ok: true, caseId: result.id, referenceNumber: result.reference_number };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to submit report." };
  }
}

export async function finalizeNewCaseAction(caseId: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const { supabase } = await requireUser();
    await runAssessmentForCase(supabase, caseId);
    revalidatePath("/my-reports");
    revalidatePath(`/cases/${caseId}`);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to finalize assessment" };
  }
}

export async function regenerateAssessmentAction(caseId: string): Promise<ActionState> {
  try {
    const { supabase, profile } = await requireUser();
    if (profile?.role !== "officer" && profile?.role !== "supervisor") {
      return { error: "Only officers or supervisors can run a new assessment." };
    }
    await runAssessmentForCase(supabase, caseId);
    revalidatePath(`/cases/${caseId}`);
    return { success: "A new advisory assessment version has been saved (earlier versions retained for audit)." };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Assessment failed." };
  }
}

export async function updateStatusAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await requireUser();
  const caseId = String(formData.get("case_id") ?? "");
  const newStatus = String(formData.get("new_status") ?? "");
  const publicUpdate = String(formData.get("public_update") ?? "").trim();
  const priority = String(formData.get("priority") ?? "");
  const verificationDecision = String(formData.get("verification_decision") ?? "");

  if (!STATUSES.includes(newStatus as CaseStatus)) return { error: "Choose a valid case status." };
  if (publicUpdate.length < 5) return { error: "Write a clear public update that the reporter will see." };

  const { error } = await supabase.rpc("update_case_status", {
    p_case_id: caseId,
    p_new_status: newStatus,
    p_public_update: publicUpdate,
    p_priority: priority || null,
    p_verification_decision: verificationDecision || null,
  });
  if (error) return { error: error.message };
  revalidatePath(`/cases/${caseId}`);
  revalidatePath("/officer");
  revalidatePath("/my-reports");
  return { success: "Status update saved and added to the reporter-visible timeline." };
}

export async function addInternalNoteAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await requireUser();
  const caseId = String(formData.get("case_id") ?? "");
  const note = String(formData.get("note") ?? "").trim();
  if (note.length < 2) return { error: "Note cannot be empty." };

  const { error } = await supabase.rpc("add_internal_note", { p_case_id: caseId, p_note: note });
  if (error) return { error: error.message };
  revalidatePath(`/cases/${caseId}`);
  return { success: "Internal note saved. Reporters cannot see internal notes." };
}

export async function assignCaseAction(caseId: string, officerId: string): Promise<ActionState> {
  const { supabase } = await requireUser();
  const { error } = await supabase.rpc("assign_case", { p_case_id: caseId, p_officer_id: officerId });
  if (error) return { error: error.message };
  revalidatePath(`/cases/${caseId}`);
  revalidatePath("/officer");
  return { success: "Assignment recorded." };
}

export async function closeCaseAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await requireUser();
  const caseId = String(formData.get("case_id") ?? "");
  const outcomeCategory = String(formData.get("outcome_category") ?? "").trim();
  const closureReason = String(formData.get("closure_reason") ?? "").trim();
  const publicUpdate = String(formData.get("public_update") ?? "").trim();

  if (!outcomeCategory) return { error: "Select an outcome category." };
  if (closureReason.length < 10) return { error: "Provide a closure reason of at least 10 characters." };
  if (publicUpdate.length < 5) return { error: "Provide a reporter-visible public update." };

  const { error } = await supabase.rpc("close_case", {
    p_case_id: caseId,
    p_outcome_category: outcomeCategory,
    p_closure_reason: closureReason,
    p_public_update: publicUpdate,
  });
  if (error) return { error: error.message };
  revalidatePath(`/cases/${caseId}`);
  revalidatePath("/officer");
  revalidatePath("/my-reports");
  return { success: "Case closed with a recorded outcome. The reporter has been notified." };
}

export async function submitFeedbackAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await requireUser();
  const caseId = String(formData.get("case_id") ?? "");
  const rating = Number(formData.get("rating") ?? 0);
  const feedback = String(formData.get("feedback") ?? "").trim();
  if (rating < 1 || rating > 5) return { error: "Select a rating from 1 to 5." };

  const { error } = await supabase.rpc("submit_feedback", {
    p_case_id: caseId,
    p_rating: rating,
    p_feedback: feedback,
  });
  if (error) return { error: error.message };
  revalidatePath(`/cases/${caseId}`);
  return { success: "Thank you — your handling feedback has been recorded." };
}

export async function reviewAssessmentAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, profile } = await requireUser();
  if (profile?.role !== "officer" && profile?.role !== "supervisor") {
    return { error: "Only authorized officers can review assessments." };
  }
  const assessmentId = String(formData.get("assessment_id") ?? "");
  const caseId = String(formData.get("case_id") ?? "");
  const reviewStatus = String(formData.get("review_status") ?? "");
  const notes = String(formData.get("review_notes") ?? "");
  const correctedCategory = String(formData.get("corrected_category") ?? "");
  const applyCategory = formData.get("apply_category") === "on";

  if (!["accepted", "corrected", "rejected"].includes(reviewStatus)) return { error: "Invalid review decision." };
  if (reviewStatus === "corrected" && !correctedCategory) return { error: "Select the corrected category." };

  const { error } = await supabase.rpc("review_ai_assessment", {
    p_assessment_id: assessmentId,
    p_review_status: reviewStatus,
    p_review_notes: notes,
    p_corrected_category: correctedCategory || null,
    p_apply_category: applyCategory,
  });
  if (error) return { error: error.message };
  revalidatePath(`/cases/${caseId}`);
  return { success: "Review decision recorded in the audit trail." };
}

export async function markNotificationReadAction(formData: FormData): Promise<void> {
  const { supabase } = await requireUser();
  const id = String(formData.get("notification_id") ?? "");
  await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", id);
  revalidatePath("/my-reports");
}

export async function setUserRoleAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await requireUser();
  const userId = String(formData.get("user_id") ?? "");
  const role = String(formData.get("role") ?? "");
  if (!["reporter", "officer", "supervisor"].includes(role)) return { error: "Invalid role." };
  const { error } = await supabase.rpc("set_user_role", { p_user_id: userId, p_role: role });
  if (error) return { error: error.message };
  revalidatePath("/admin");
  revalidatePath("/officer");
  return { success: "User role updated." };
}

export async function setAccountStatusAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await requireUser();
  const userId = String(formData.get("user_id") ?? "");
  const status = String(formData.get("account_status") ?? "");
  const verification = String(formData.get("verification_status") ?? "");
  const { error } = await supabase.rpc("set_account_status", {
    p_user_id: userId,
    p_status: status,
    p_verification_status: verification || null,
  });
  if (error) return { error: error.message };
  revalidatePath("/admin");
  return { success: "Account status updated." };
}

export async function updateHandlingTargetAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await requireUser();
  const category = String(formData.get("category") ?? "");
  const review = Number(formData.get("review_due_hours") ?? 0);
  const resolution = Number(formData.get("resolution_due_hours") ?? 0);
  if (review <= 0 || resolution <= review) return { error: "Review target must be positive and smaller than resolution target." };
  const { error } = await supabase.rpc("update_handling_target", {
    p_category: category,
    p_review_due_hours: review,
    p_resolution_due_hours: resolution,
  });
  if (error) return { error: error.message };
  revalidatePath("/admin");
  revalidatePath("/transparency");
  return { success: `Updated handling targets for ${category}.` };
}
