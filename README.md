# Ngori Report

**Incident Reporting & Public Accountability Platform — Kenya MVP prototype**

Ngori Report is a Next.js (App Router) + Supabase application implementing the end-to-end incident reporting and case accountability workflow defined in the product specification below: private citizen submissions with unique reference numbers, role-based case queues, timestamped public progress updates, private internal notes, access-controlled documents, source-grounded advisory legal analysis, a full audit trail, closure outcomes with reporter feedback, and a public aggregate transparency dashboard.

> **Not an emergency service.** Users facing immediate danger are directed to Kenya Police emergency numbers (999 / 112) or the nearest police station. Use **synthetic data only** for demonstrations.

---

## 1. Quick start (local development)

1. Create a project at [Supabase](https://supabase.com/dashboard) (a free project is fine).
2. Apply the database migration in **one step**:
   - **Option A (SQL Editor):** Open Supabase Dashboard → **SQL Editor**, paste the full contents of `supabase/migrations/202701010001_ngori_mvp.sql`, and click **Run**.
   - **Option B (Supabase CLI):** Link your project (`supabase link --project-ref <ref>`) and run `supabase db push`.
3. In Supabase Dashboard → **Authentication → Sign In / Providers → Email**:
   - For fast hackathon demos, disable **Confirm email** (or run the seed script which creates pre-confirmed demo users via the Admin API).
   - Add your Vercel production URL and `http://localhost:3000/**` to **Authentication → URL Configuration → Redirect URLs**.
4. Copy `.env.example` to `.env.local` and fill in:

   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable-or-anon-key>
   SUPABASE_SERVICE_ROLE_KEY=<service-role-key> # server-only, used for signed URLs & seeding
   ```

5. Install and seed demo data, then start the dev server:

   ```bash
   npm install
   npm run seed:demo
   npm run dev
   ```

6. Open `http://localhost:3000`. On `/auth/login` you can click a **one-click demo login** button for each role.

### Demo accounts (created by `npm run seed:demo`)

| Role | Email | Password | What to test |
| --- | --- | --- | --- |
| Citizen / Reporter | `citizen.demo@example.com` | `NgoriDemo!2027` | Submit a report, get reference number, view public timeline, respond to info requests, upload docs, leave closure feedback |
| Case Officer | `officer.demo@example.com` | `NgoriDemo!2027` | Triage unassigned cases, take an assignment, run AI analysis, record verification decisions & status updates, write internal notes, close with outcome |
| Supervisor | `supervisor.demo@example.com` | `NgoriDemo!2027` | Assign/reassign officers, review overdue workload, manage user roles, edit handling targets, view global audit log |

The seed script creates 4 synthetic cases (`is_demo = true`) covering: an overdue in-progress theft case, a fraud case awaiting reporter information, a closed assault case with recorded outcome and reporter feedback, and an overdue unassigned cybercrime case. It is **idempotent** (won't duplicate demo cases unless you pass `--force`).

---

## 2. Deploying to Vercel (fixing the deployed link)

1. Push this branch/PR to GitHub and merge to `main` (or connect the branch in Vercel).
2. In Vercel → Project `ngori-report` → **Settings → Environment Variables**, add for **Production** (and Preview if desired):
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (server-only; **never** prefix with `NEXT_PUBLIC_`)
3. Apply the SQL migration to the **production** Supabase project.
4. **Redeploy** from Vercel Deployments (`Redeploy` without cache, or push a commit). `NEXT_PUBLIC_*` variables are baked into the build, so setting them without redeploying will leave the old build unchanged.
5. Run `npm run seed:demo` locally pointed at the production Supabase URL/keys (or skip if you don't want demo data in production) and log in with the demo buttons.
6. Share **`https://ngori-report.vercel.app`**. Deployment-specific URLs (`ngori-report-<hash>-...vercel.app`) are protected by Vercel SSO by default.

---

## 3. Architecture & security model

### Server-enforced role-based access control

Roles are stored in `public.profiles.role` (`reporter`, `officer`, `supervisor`). All sensitive checks run in **Postgres Row-Level Security (RLS)** and **security-definer RPC functions** — never only in React components.

| Capability | Reporter | Case Officer | Supervisor |
| --- | --- | --- | --- |
| Create incident report | Yes (own account) | Yes | Yes |
| Read a case row | Own reports only | Unassigned queue + assigned to them | All cases |
| Public status timeline | Own reports only | Accessible cases | All |
| Internal notes | **Never** (separate table + RPC) | Assigned case only | All cases |
| Advance status / record verification decision | No | Assigned case only | Yes |
| Assign cases | No | Self-assign unassigned case | Assign/reassign any officer |
| Close case with outcome | No | Assigned case only | Yes |
| Submit handling feedback | Own case once resolved/closed | View feedback on cases | View all |
| View `staff_only` documents | Never | Only if case access permits | Yes |
| AI assessments & review | Hidden (advisory internal) | Accessible cases; review requires work permission | All |
| Public stats | Aggregate RPC only | Aggregate RPC | Aggregate RPC |

Key implementation details:
- **Internal notes isolation:** `case_status_history` holds *only* reporter-visible fields (`public_update`). Internal notes live in `case_internal_notes` with RLS restricting `SELECT` to the assigned officer or supervisor, and have **no direct INSERT grant** for client roles (inserts go through `add_internal_note` RPC).
- **All writes via audited RPCs:** `anon`/`authenticated` are granted `SELECT` only on case tables. Mutations go through `security definer` functions (`create_case`, `update_case_status`, `assign_case`, `close_case`, `record_document_metadata`, etc.) that re-check permissions with `auth.uid()`, write `audit_events`, update timelines, and enqueue reporter notifications atomically.
- **Reference numbers:** `NGR-YYYY-NNNNNN` generated from a Postgres sequence inside `create_case` with a unique constraint and collision retry.
- **Documents:** Private Supabase Storage bucket `case-documents` (PDF/JPG/PNG/WebP, max 10 MB, SHA-256 hash recorded). Uploads go through `/api/cases/[caseId]/documents` which validates file type/size, uploads under the user's JWT (storage RLS enforced), and writes metadata via RPC. Downloads go through `/api/documents/[documentId]/download` which checks RLS on the document row, **writes a `document_downloaded` audit event first**, then issues a **120-second signed URL** (redirect — URLs never appear in public pages or DB).
- **Public dashboard safety:** `get_public_stats()` is a `security definer` function callable by `anon` that returns **only aggregated counts and averages** for two buckets: `demo` (`is_demo = true`, synthetic) and `live` (`is_demo = false`, operational). `anon` has **no SELECT grant on any table**.

### AI-assisted analysis — grounded and auditable

`lib/ai/analysis.ts` (`ngori-kb-rules-1.0.0`) is a deterministic, versioned retrieval-and-rules engine over `lib/ai/knowledge-base.ts`:

- **Why deterministic rules by default?** It runs with **zero extra API keys**, is fully reproducible for tests, and **cannot hallucinate statutes or section numbers**. It suggests a category via keyword scoring, retrieves only curated knowledge-base entries, detects missing facts, and compares case age against handling targets.
- **Verbatim vs. summary separation:** Every legal reference explicitly tags `excerpt_type: "verbatim"` (word-for-word checked text) or `"summary"` (paraphrase of a verified section — officer must open the linked Kenya Law page). URLs point to official Kenya Law (`kenyalaw.org`) or official text hosts.
- **Human review loop:** Officers can accept, correct (optionally applying a corrected category to the case), or reject an assessment with reviewer notes. Every version and review decision is retained in `ai_assessments` and `audit_events`. Reporters never see unreviewed AI output.

### Overdue rules

Configured per category in `handling_targets` (`review_due_hours`, `resolution_due_hours`, editable by supervisors at `/admin`). A case is overdue when:
1. It is open and in `submitted` or `under_review` beyond `review_due_hours` since submission, **or**
2. It is open beyond `resolution_due_hours` since submission.

The same rule is implemented in Postgres (`is_case_overdue`) for public aggregates and in TypeScript (`computeOverdueInfo`) for UI badges.

---

## 4. Demo acceptance walkthrough (README §10)

1. **Log in as Citizen** → *Submit a report* → fill category, time, location, description and a PDF/photo → **Submit incident report**. Save the `NGR-...` reference shown.
2. While still logged in, open the case: initial **AI analysis** has already been generated (visible to officers), public timeline shows *Submitted*.
3. **Sign in as Supervisor** → *Officer queue* → open the new case → **Assign** it to `David Otieno (Officer)`. Citizen receives a notification.
4. **Sign in as Case Officer** → open the case → review the AI assessment and legal citations on Kenya Law → record a review decision (Accept / Correct / Reject).
5. In **Update status & verification**, choose status `In progress` (or `Awaiting your information`), write a public update → Save.
6. Add an **Internal note** and optionally upload a `staff_only` document.
7. **Sign back in as Citizen** → open the case (refresh): you see the new public status update and notification — **not** the internal note, AI panel or staff-only document. Respond with additional info/documents.
8. **Sign in as Case Officer** → close with an outcome and closure reason.
9. **As Citizen** → view outcome and submit a star rating + feedback.
10. Open **`/transparency`** in an **incognito / fresh browser session** (logged out) → confirm aggregate live counts and metrics updated, while synthetic demo stats remain separate and no case details are exposed.

Run `npm run seed:demo` beforehand to have all three roles and four rich demo cases ready without any manual database edits.

---

## Product Specification (README spec — merge conflict markers cleaned)

# Product Specification: Incident Reporting & Public Accountability Platform

**Working title:** Ngori Report 
**Initial institutional client:** Police department (simulated for the MVP)  
**Initial market:** Kenya  
**Product stage:** MVP / hackathon prototype  
**Product type:** Web-based incident reporting and case accountability system

## 1. Problem Statement

Citizens need a structured way to report incidents, submit relevant information, and track the handling of their reports. Where existing reporting processes do not provide accessible progress updates or clear records of actions taken, reporters may struggle to understand the status of their cases and hold responsible institutions accountable.

The proposed platform provides a centralized digital workflow for submitting incident reports, managing their progress, recording actions taken, and generating accountability information.

The platform will use AI to assist with incident classification, identification of potentially relevant legal provisions, detection of missing information, and comparison of recorded case progress against applicable procedural guidance.

**Core problem:** How can incident reporting become more traceable, accessible, and accountable from submission through resolution?

**Product objective:** Demonstrate an end-to-end reporting and tracking workflow that improves visibility into case handling while protecting sensitive information.

## 2. Target Users

### Primary users

**A. Citizens / Reporters**
- Submit incident reports.
- Receive a unique reference number.
- View permitted updates on their reports.
- Provide additional information and upload authorized documents.
- Receive notifications when their cases change status.
- Submit feedback on the handling of their reports.

**B. Case-handling officers**
- View reports assigned to them.
- Review incident details and authorized attachments.
- Assess AI-generated classifications and legal references.
- Update case status and record actions taken.
- Request additional information from reporters.
- Record outcomes and reasons for closure.

**C. Supervisors / Institutional administrators**
- Assign and reassign cases.
- Monitor workload and overdue cases.
- Review case histories and escalations.
- Monitor aggregate performance indicators.
- Audit actions taken by authorized users.

### Secondary users

**D. Public / Community members**
- View explicitly published, non-sensitive institutional reports and aggregate statistics.
- Raise public-interest issues in a future release.
- Comment on published issues and official responses where enabled.

**Initial scope decision:** The MVP will prioritize individual incident reporting and case tracking. Public civic issues and community discussions will be deferred until the private case-management workflow works reliably.

## 3. Core Workflow

### A. Incident reporting

1. A reporter creates an account or uses an approved reporting method.
2. The reporter selects an incident category and provides the required details.
3. The system validates required fields and identifies missing information.
4. The reporter submits the report.
5. The system generates a unique case reference and records the submission time.
6. The reporter receives confirmation that the report has been received.

### B. Verification and review

1. The system records the account's verification status.
2. An authorized officer reviews the submitted information.
3. The officer records whether the report is accepted for processing, requires additional information, or is referred elsewhere.
4. Any verification decision is recorded with its timestamp and responsible user.
5. AI-generated classifications remain advisory until reviewed by an authorized person.

Account verification does not automatically establish the truth of an allegation. Likewise, an unverified report is not necessarily a false report.

### C. Case handling and progress tracking

1. An authorized supervisor assigns the case to a responsible officer or unit.
2. The assigned officer reviews the report and records actions taken.
3. Each status change creates a timestamped history entry.
4. The reporter views updates permitted for their role.
5. The reporter may provide additional information or permitted documents.
6. Cases that exceed configured handling intervals are flagged for review.
7. An authorized officer records the outcome and closure reason.
8. The reporter may submit feedback on the handling of the case.

### D. AI-assisted analysis

1. The system analyzes the incident description and available structured fields.
2. It suggests an incident category and potentially relevant legal provisions.
3. It identifies missing information and possible next procedural steps.
4. It compares recorded progress with applicable procedural guidance, where a reliable reference exists.
5. It generates a structured summary with supporting sources, limitations, and items requiring human review.
6. Authorized users review the analysis and record any corrections or decisions.

### E. Public accountability

For the MVP, the platform will display aggregate statistics derived from demonstration data. It will not expose individual case files or sensitive evidence through the public dashboard.

Public civic issue submissions, community comments, and official public responses will be considered in a later release.

## 4. MVP Features

The MVP will implement one complete workflow rather than several incomplete modules.

### Feature 1: Incident submission
- Reporter account creation and login.
- Incident category, description, date, and location fields.
- Optional contact information and permitted attachments.
- Required-field validation.
- Unique case reference generation.
- Submission confirmation.

### Feature 2: Case tracking
- Case list and case-detail view for the reporter.
- Defined case statuses.
- Timestamped status history.
- Officer progress updates.
- Additional-information requests.
- Reporter feedback at closure.

### Feature 3: Officer dashboard
- Secure officer login.
- Queue of submitted and assigned cases.
- Case review and assignment.
- Status updates and action notes.
- Access-controlled document viewing.
- Case closure with an outcome and reason.

### Feature 4: AI-assisted case analysis
- Suggested incident classification.
- Retrieval of relevant passages from a limited, verified legal knowledge base.
- Identification of missing information.
- Suggested procedural actions for human review.
- Comparison of recorded progress against applicable procedural guidance.
- Structured analysis report containing citations, limitations, and review status.

### Feature 5: Audit trail
- Record of case creation and status changes.
- Record of assignment and reassignment.
- Record of document uploads and access-sensitive actions.
- Record of AI-generated assessments and subsequent human corrections.
- Attribution of actions to authenticated users.

### Feature 6: Public accountability dashboard
- Aggregate case counts by category and status.
- Demonstration response-time and resolution-time statistics.
- Clear distinction between live operational data and synthetic demo data.
- No public access to raw evidence or restricted case details.

### MVP acceptance criterion

A reporter can submit a case, receive a reference number, and view its progress; an officer can review and update the case; the AI can produce a source-grounded assessment; and the public dashboard can display aggregate statistics without exposing restricted information.

## 5. Explicitly Excluded Features

The following will not be implemented in the first version:

- Direct integration with live police databases or dispatch systems.
- Automated arrest, prosecution, guilt, or legal-liability decisions.
- Automatic determination that a complaint or piece of evidence is truthful.
- Biometric verification, facial recognition, or automated identity-document verification.
- Public browsing of individual police reports or case evidence.
- Nationwide deployment or integrations across multiple government agencies.
- Native Android or iOS applications.
- Blockchain-based evidence storage or case tracking.
- Automated emergency dispatch or emergency-response guarantees.
- Public comments on confidential cases.
- Automated legal representation or definitive legal advice.
- Production use with real sensitive case data before appropriate security, legal, and institutional reviews.

The MVP is not an emergency-reporting channel. Its interface must clearly direct users facing immediate danger to appropriate established emergency services.

## 6. User Roles and Permissions

### Reporter
- Create and submit reports.
- View their own reports and permitted status updates.
- Upload permitted additional information.
- View feedback requests and submit feedback.
- Cannot assign cases, edit official case records, or view other reporters' cases.

### Case officer
- View cases assigned to them or otherwise explicitly authorized.
- Review relevant case details and attachments.
- Add progress updates and request information.
- Review AI analysis and record corrections.
- Cannot change system-wide permissions or access unrelated restricted cases without authorization.

### Supervisor / administrator
- Assign cases and manage officer workloads.
- Review escalations and case histories.
- Manage authorized users and role assignments.
- Access aggregate operational reports.
- Perform only those case-access and administrative actions permitted by the institutional policy.

### Public visitor
- View approved public information and aggregate statistics.
- Cannot view confidential case information or raw evidence.
- May access public civic issue features when these are introduced.

**Important:** Administrative privileges must not automatically imply unrestricted access to every document. Sensitive information should be protected through explicit permissions and audit logging.

## 7. Initial Data Model

The initial relational database will contain the following entities.

### Users
- `id`
- `name`
- `email`
- `role`
- `account_status`
- `verification_status`
- `created_at`

### Cases
- `id`
- `reference_number`
- `reporter_id`
- `category`
- `description`
- `incident_datetime`
- `location`
- `status`
- `priority`
- `created_at`
- `closed_at`

### Case Assignments
- `id`
- `case_id`
- `assigned_to`
- `assigned_by`
- `assigned_at`
- `ended_at`

### Case Status History
- `id`
- `case_id`
- `previous_status`
- `new_status`
- `changed_by`
- `public_update`
- `internal_note`
- `created_at`

### Case Documents
- `id`
- `case_id`
- `uploaded_by`
- `storage_key`
- `file_hash`
- `document_classification`
- `access_level`
- `created_at`

### AI Assessments
- `id`
- `case_id`
- `model_version`
- `suggested_category`
- `legal_references`
- `missing_information`
- `suggested_actions`
- `progress_assessment`
- `limitations`
- `review_status`
- `created_at`

### Audit Events
- `id`
- `actor_id`
- `case_id`
- `action`
- `target_type`
- `target_id`
- `created_at`

### Case Outcomes
- `id`
- `case_id`
- `outcome_category`
- `closure_reason`
- `recorded_by`
- `created_at`

### Reporter Feedback
- `id`
- `case_id`
- `reporter_id`
- `rating`
- `feedback`
- `created_at`

The database may evolve as requirements become clearer. Access controls, relationships, validation rules, and data-retention requirements must be designed alongside the schema rather than added as an afterthought.

## 8. AI Responsibilities and Limitations

### AI responsibilities

1. **Classification:** Suggest a category and subcategory from the supplied incident details.
2. **Legal information retrieval:** Retrieve potentially relevant provisions from an approved Kenyan legal knowledge base.
3. **Information-gap detection:** Identify missing facts that may be necessary for an authorized reviewer.
4. **Procedural assistance:** Suggest possible next steps based on documented procedures.
5. **Progress comparison:** Compare recorded actions with applicable procedural or remedial guidance, flagging apparent gaps.
6. **Report generation:** Produce a structured summary of the incident, recorded actions, outstanding information, and current status.

### AI requirements

- Legal claims must be linked to identifiable source documents and relevant provisions.
- The system must distinguish verified source text from AI-generated interpretation.
- The AI must indicate when available information is insufficient.
- Recommendations must remain advisory.
- Authorized human reviewers must be able to correct or reject AI suggestions.
- The system must retain the assessment and its model/version metadata for auditing.
- The AI must not invent legal provisions, procedural requirements, case updates, or evidence.
- The AI must not independently publish sensitive case information.

### Legal knowledge base

The initial knowledge base will cover a limited set of incident categories using verified Kenyan constitutional provisions, relevant legislation, and authoritative procedural guidance.

Each source should include its title, issuing authority, publication or revision date where available, relevant section, and source URL.

The knowledge base must be reviewed for currency and applicability. Retrieval from a source does not itself establish that a particular legal provision applies to an individual case.

## 9. Security and Privacy Assumptions

The platform may process personal information, allegations of criminal conduct, witness details, and potentially sensitive evidence. The prototype must therefore be designed with a clear separation between demonstration functionality and production readiness.

### MVP requirements
- Use synthetic data for public demonstrations.
- Apply role-based access controls on the server, not only in the interface.
- Require authentication for restricted case information.
- Store uploaded documents in private storage with controlled access.
- Validate uploads and restrict allowed file types and sizes.
- Avoid placing sensitive information in public URLs, application logs, or AI prompts unnecessarily.
- Use secure transport and appropriately protected secrets.
- Record important case-management and administrative actions.
- Separate internal notes from reporter-visible updates.
- Prevent public dashboards from exposing identifiable case information.
- Establish basic backup, recovery, and data-retention procedures.

### Before production deployment
- Conduct a privacy impact assessment where required.
- Review compliance with Kenya's Data Protection Act, 2019, and applicable regulations.
- Establish a lawful basis for processing, appropriate notices, and data-subject rights procedures.
- Define retention, deletion, access, disclosure, and incident-response policies.
- Assess the security of the AI provider and the handling of submitted data.
- Establish institutional authorization, access policies, and operational responsibilities.
- Conduct independent security testing and obtain appropriate legal review.
- Establish procedures for correcting inaccurate records and handling malicious or abusive submissions.

Identity verification, allegation verification, and evidence authenticity are separate processes. The platform must not treat any one of them as proof of the others.

## 10. Success Metrics

The MVP will be evaluated on whether it completes the intended workflow, produces useful AI assistance, and protects information appropriately.

### Functional metrics
- At least 95% of valid test submissions create a case successfully.
- 100% of successfully created test cases receive unique reference numbers.
- 100% of tested status changes appear in the case history with the correct actor and timestamp.
- All tested role-permission scenarios behave as specified.
- All tested restricted-document access attempts are denied to unauthorized users.
- One demonstration case completes the full workflow from submission to recorded resolution.

### AI quality metrics
- Classification performance is evaluated against a manually labelled test set.
- Legal references are checked against the approved source material.
- Unsupported legal citations are treated as critical failures.
- Missing-information suggestions are evaluated by a human reviewer.
- Progress assessments are checked against predefined test scenarios.
- AI-generated assessments are distinguishable from verified case facts and official decisions.

Targets for classification accuracy and other AI performance measures must be set after creating a representative test set; they should not be invented before evaluation.

### Usability metrics
- At least 80% of test users can submit a report without assistance.
- At least 80% of test users can locate a case and understand its current status.
- Test users can distinguish public updates from confidential internal notes.

### Accountability metrics
- Every tested case assignment, status change, and closure has an attributable record.
- The dashboard's aggregate statistics reconcile with the underlying test data.
- Overdue cases can be identified using configurable rules.
- Every displayed performance metric has a defined calculation method.

### Demo acceptance test

A successful MVP demonstration must show:

1. A citizen submits a synthetic incident.
2. The platform generates a reference number.
3. The AI produces a structured assessment with traceable legal references.
4. An officer reviews and assigns the case.
5. The officer records an action and updates the status.
6. The citizen sees the permitted progress update.
7. The case is closed with a recorded outcome.
8. The public dashboard updates its aggregate statistics without exposing restricted information.

**Definition of success:** A working, testable end-to-end workflow with measurable results, transparent AI limitations, and demonstrable access controls—not merely a polished interface or an AI chatbot.

---

## Decisions to confirm before implementation

1. The initial incident categories and the exact legal sources to support them.
2. Whether reports can be submitted anonymously or only through registered accounts.
3. Which case statuses reporters can see and which information remains internal.
4. Which documents may be uploaded, who can access them, and how long they are retained.
5. Whether the initial prototype will use synthetic data exclusively.
6. The institutional workflow and escalation rules to simulate.
7. The exact success criteria for the hackathon and the available development timeline.
