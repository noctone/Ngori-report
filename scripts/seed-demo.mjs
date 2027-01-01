/**
 * Ngori Report demo seeder.
 * Creates 3 demo auth users (reporter, officer, supervisor) and 4 synthetic cases
 * that exercise the REAL application RPCs (create, assign, status update, close, feedback).
 *
 * Idempotent: skips case creation if synthetic demo cases already exist (use --force to add another batch).
 * Run locally: node --env-file=.env.local scripts/seed-demo.mjs  (or npm run seed:demo)
 */
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || serviceKey;

if (!url || !serviceKey || !publicKey) {
  console.error("Missing env vars. Set NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in .env.local.");
  process.exit(1);
}

const PASSWORD = "NgoriDemo!2027";
const USERS = [
  { key: "reporter", email: "citizen.demo@example.com", name: "Amina Demo (Citizen)", role: "reporter" },
  { key: "officer", email: "officer.demo@example.com", name: "David Otieno (Officer)", role: "officer" },
  { key: "supervisor", email: "supervisor.demo@example.com", name: "Grace Kamau (Supervisor)", role: "supervisor" },
];

const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
const force = process.argv.includes("--force");

async function ensureUser(spec) {
  const { data: list, error: listErr } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (listErr) throw listErr;
  const existing = list.users.find((u) => u.email?.toLowerCase() === spec.email.toLowerCase());
  let id;
  if (existing) {
    const { data, error } = await admin.auth.admin.updateUserById(existing.id, { password: PASSWORD, email_confirm: true, user_metadata: { name: spec.name } });
    if (error) throw error;
    id = data.user.id;
    console.log(`Updated existing auth user ${spec.email} (${id})`);
  } else {
    const { data, error } = await admin.auth.admin.createUser({
      email: spec.email, password: PASSWORD, email_confirm: true, user_metadata: { name: spec.name },
    });
    if (error) throw error;
    id = data.user.id;
    console.log(`Created auth user ${spec.email} (${id})`);
  }
  const { error: profErr } = await admin.from("profiles").update({ name: spec.name, role: spec.role, account_status: "active" }).eq("id", id);
  if (profErr) throw new Error(`Profile update failed for ${spec.email}: ${profErr.message} — did you run the SQL migration first?`);
  return id;
}

async function sessionFor(email) {
  const client = createClient(url, publicKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await client.auth.signInWithPassword({ email, password: PASSWORD });
  if (error) throw new Error(`Sign-in failed for ${email}: ${error.message}`);
  return client;
}

async function mustRpc(client, fn, args, label) {
  const { data, error } = await client.rpc(fn, args);
  if (error) throw new Error(`${label} (${fn}) failed: ${error.message}`);
  return data;
}

async function main() {
  const ids = {};
  for (const u of USERS) ids[u.key] = await ensureUser(u);

  const [{ data: existingDemo }, { count: officerCount }] = await Promise.all([
    admin.from("cases").select("id").eq("is_demo", true).limit(1),
    admin.from("cases").select("*", { count: "exact", head: true }).eq("is_demo", true),
  ]);
  console.log(`Existing synthetic demo cases: ${officerCount ?? 0}`);

  if (existingDemo && existingDemo.length > 0 && !force) {
    console.log("Demo cases already exist — skipping case creation to avoid duplicates. Pass --force to add another batch.");
  } else {
    const reporter = await sessionFor(USERS[0].email);
    const officer = await sessionFor(USERS[1].email);
    const supervisor = await sessionFor(USERS[2].email);
    const dayAgo = (days) => new Date(Date.now() - days * 86400000).toISOString();

    // 1. Theft case — in progress, backdated 35 days -> overdue resolution target
    const t1 = await mustRpc(reporter, "create_case", {
      p_category: "theft",
      p_description: "My motorcycle was stolen outside the market parking bay while I was unloading goods. Neighbours saw two men push it toward a van. I have the logbook copy and purchase receipt.",
      p_incident_datetime: dayAgo(35), p_location: "Gikomba Market parking bay, Nairobi", p_contact_info: "+254700000001", p_priority: "high", p_is_demo: false,
    });
    await mustRpc(officer, "assign_case", { p_case_id: t1.id, p_officer_id: ids.officer }, "self-assign theft");
    await mustRpc(officer, "update_case_status", {
      p_case_id: t1.id, p_new_status: "in_progress", p_priority: "high",
      p_public_update: "Officer assigned and reviewing CCTV points near the market parking bay. Please confirm your motorcycle registration number and upload the logbook copy.",
      p_verification_decision: "accepted",
    }, "theft in_progress");
    await admin.from("cases").update({ is_demo: true, created_at: dayAgo(35) }).eq("id", t1.id);

    // 2. Fraud case — awaiting reporter information (unassigned review done by supervisor)
    const t2 = await mustRpc(reporter, "create_case", {
      p_category: "fraud",
      p_description: "Someone advertised a fake import clearance job online and asked for an advance facilitation payment via mobile money. They stopped responding after I paid KSh 18,500.",
      p_incident_datetime: dayAgo(2), p_location: "Online (WhatsApp) — reporter based in Nairobi", p_contact_info: null, p_priority: "medium", p_is_demo: false,
    });
    await mustRpc(supervisor, "assign_case", { p_case_id: t2.id, p_officer_id: ids.officer }, "supervisor assign fraud");
    await mustRpc(officer, "update_case_status", {
      p_case_id: t2.id, p_new_status: "awaiting_information", p_priority: "medium",
      p_public_update: "Thank you. To verify the payment trail, please upload an unedited screenshot or statement line showing the M-Pesa transaction reference code and recipient number.",
      p_verification_decision: "requires_information",
    }, "fraud awaiting info");
    await admin.from("cases").update({ is_demo: true, created_at: dayAgo(2) }).eq("id", t2.id);

    // 3. Assault case — closed with outcome, reporter left feedback
    const t3 = await mustRpc(reporter, "create_case", {
      p_category: "assault",
      p_description: "I was assaulted during a dispute at a bus terminus and sustained an arm injury. A security guard witnessed the incident and clinic records document the injury.",
      p_incident_datetime: dayAgo(6), p_location: "Bus terminus, Mlolongo, Machakos County", p_contact_info: null, p_priority: "medium", p_is_demo: false,
    });
    await mustRpc(supervisor, "assign_case", { p_case_id: t3.id, p_officer_id: ids.officer }, "assign assault");
    await mustRpc(officer, "update_case_status", {
      p_case_id: t3.id, p_new_status: "in_progress", p_priority: "medium",
      p_public_update: "Witness statements have been recorded and the file is being forwarded for prosecutorial review.", p_verification_decision: "accepted",
    }, "assault in_progress");
    await mustRpc(officer, "close_case", {
      p_case_id: t3.id, p_outcome_category: "referred_to_dpp_court",
      p_closure_reason: "Witness statements and medical records compiled and file referred to ODPP for prosecutorial consideration.",
      p_public_update: "Investigation file and supporting statements have been referred to the Office of the Director of Public Prosecutions. Reference retained for follow-up.",
    }, "close assault");
    await mustRpc(reporter, "submit_feedback", { p_case_id: t3.id, p_rating: 4, p_feedback: "Status updates were clear and I could follow what happened next." }, "feedback");
    await admin.from("cases").update({ is_demo: true, created_at: dayAgo(6) }).eq("id", t3.id);

    // 4. Unassigned cybercrime case — backdated 5 days so review target (96h) is overdue
    const t4 = await mustRpc(reporter, "create_case", {
      p_category: "cybercrime",
      p_description: "My social media account was accessed without my permission after I clicked a phishing link and shared a one-time code. The profile is now messaging my contacts.",
      p_incident_datetime: dayAgo(5), p_location: "Remote / online — Kisumu", p_contact_info: null, p_priority: "medium", p_is_demo: false,
    });
    await admin.from("cases").update({ is_demo: true, created_at: dayAgo(5) }).eq("id", t4.id);

    console.log("Created 4 synthetic demo cases (overdue in-progress, awaiting-info, closed+feedback, overdue unassigned).");
  }

  console.log("\nDemo accounts ready (password for all three):", PASSWORD);
  for (const u of USERS) console.log(`  ${u.role.padEnd(10)} ${u.email}`);
}

main().catch((err) => {
  console.error("\nSeed failed:", err.message ?? err);
  process.exit(1);
});
