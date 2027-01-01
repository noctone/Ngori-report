import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient, hasServiceRoleKey } from "@/lib/supabase/admin";
import type { DocumentRow } from "@/lib/cases/types";
import { hasEnvVars } from "@/lib/utils";

export async function GET(
  request: Request,
  context: { params: Promise<{ documentId: string }> },
) {
  if (!hasEnvVars) return NextResponse.json({ error: "Supabase is not configured." }, { status: 503 });

  const { documentId } = await context.params;
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  if (!claimsData?.claims?.sub) {
    return NextResponse.redirect(new URL("/auth/login", request.url));
  }

  // RLS on case_documents enforces case access and staff_only access level.
  const { data: doc, error } = await supabase
    .from("case_documents")
    .select("*")
    .eq("id", documentId)
    .maybeSingle();

  if (error || !doc) {
    return new NextResponse("Document not found or you are not authorized to view it.", { status: 404 });
  }

  const d = doc as DocumentRow;
  // Audit every access-sensitive download BEFORE issuing a signed URL.
  const { error: auditError } = await supabase.rpc("log_document_access", { p_document_id: d.id });
  if (auditError) {
    return new NextResponse("Could not record document access audit event; download blocked.", { status: 500 });
  }

  const signer = hasServiceRoleKey() ? createAdminClient() : supabase;
  const { data: signed, error: signError } = await signer.storage
    .from("case-documents")
    .createSignedUrl(d.storage_key, 120);

  if (signError || !signed?.signedUrl) {
    return new NextResponse("Could not create a temporary download link.", { status: 500 });
  }

  return NextResponse.redirect(signed.signedUrl, { status: 302 });
}
