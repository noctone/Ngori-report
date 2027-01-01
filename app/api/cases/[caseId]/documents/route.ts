import { NextResponse } from "next/server";
import { createHash, randomUUID } from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import {
  ALLOWED_MIME_TYPES,
  MAX_FILE_SIZE,
  type CaseRow,
} from "@/lib/cases/types";
import { hasEnvVars } from "@/lib/utils";

const EXT_BY_MIME: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export async function POST(
  request: Request,
  context: { params: Promise<{ caseId: string }> },
) {
  if (!hasEnvVars) return NextResponse.json({ error: "Supabase is not configured." }, { status: 503 });

  const { caseId } = await context.params;
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  if (!claimsData?.claims?.sub) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  // RLS ensures the caller can access this case (reporter owner or authorized staff).
  const { data: caseRow } = await supabase
    .from("cases")
    .select("*")
    .eq("id", caseId)
    .maybeSingle();
  if (!caseRow) return NextResponse.json({ error: "Case not found or access denied." }, { status: 404 });

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "Invalid multipart form data." }, { status: 400 });
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No file provided." }, { status: 400 });
  }
  if (file.size <= 0 || file.size > MAX_FILE_SIZE) {
    return NextResponse.json({ error: "File must be between 1 byte and 10 MB." }, { status: 400 });
  }
  if (!ALLOWED_MIME_TYPES.includes(file.type as (typeof ALLOWED_MIME_TYPES)[number])) {
    return NextResponse.json({ error: "Only PDF, JPEG, PNG or WebP files are allowed." }, { status: 400 });
  }

  const accessLevel = String(formData.get("access_level") ?? "reporter_and_staff");
  const classification = String(formData.get("classification") ?? "supporting_evidence");

  const buffer = Buffer.from(await file.arrayBuffer());
  const fileHash = createHash("sha256").update(buffer).digest("hex");
  const ext = EXT_BY_MIME[file.type] ?? "bin";
  const storageKey = `${caseId}/${randomUUID()}.${ext}`;
  const safeFileName = (file.name || `document.${ext}`).replace(/[^\w.\- ()]/g, "_").slice(0, 120);

  const { error: uploadError } = await supabase.storage
    .from("case-documents")
    .upload(storageKey, buffer, { contentType: file.type, upsert: false });

  if (uploadError) {
    return NextResponse.json({ error: `Storage upload failed: ${uploadError.message}` }, { status: 500 });
  }

  const { data: docId, error: metaError } = await supabase.rpc("record_document_metadata", {
    p_case_id: caseId,
    p_storage_key: storageKey,
    p_file_name: safeFileName,
    p_mime_type: file.type,
    p_size_bytes: file.size,
    p_file_hash: fileHash,
    p_classification: classification,
    p_access_level: accessLevel,
  });

  if (metaError) {
    await supabase.storage.from("case-documents").remove([storageKey]);
    return NextResponse.json({ error: metaError.message }, { status: 403 });
  }

  // Keep reference to caseRow type for lint clarity
  void (caseRow as CaseRow).reference_number;

  return NextResponse.json({ ok: true, documentId: docId });
}
