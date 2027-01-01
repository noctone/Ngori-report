import {
  CATEGORY_LABELS,
  DEFAULT_HANDLING_TARGETS,
  STATUS_LABELS,
  type CaseCategory,
  type CaseStatus,
  type HandlingTarget,
  type LegalReference,
} from "@/lib/cases/types";
import { LEGAL_KNOWLEDGE_BASE } from "./knowledge-base";

export const KNOWLEDGE_MODEL_VERSION = "ngori-kb-rules-1.0.0";

export interface AssessmentInput {
  category: CaseCategory;
  description: string;
  incidentDatetime: string;
  location: string;
  createdAt: string;
  status: string;
  documentCount: number;
  statusHistory: { newStatus: string; publicUpdate: string; createdAt: string }[];
  handlingTarget?: Pick<HandlingTarget, "review_due_hours" | "resolution_due_hours">;
}

export interface AssessmentPayload {
  model_version: string;
  suggested_category: string;
  suggested_subcategory: string | null;
  classification_rationale: string;
  summary: string;
  legal_references: LegalReference[];
  missing_information: string[];
  suggested_actions: string[];
  progress_assessment: string;
  limitations: string;
}

const CATEGORY_KEYWORDS: Record<CaseCategory, string[]> = {
  theft: ["stole", "stolen", "steal", "theft", "missing phone", "lost my", "taken from", "pickpocket", "kuibiwa", "kuiba", "uliiba", "chotara"],
  robbery: ["robbed", "robbery", "mugged", "gun", "panga", "knife", "knifepoint", "threatened", "force", "weapon", "wakora", "jambazi", "kubwa", "armed"],
  assault: ["assault", "beaten", "beat me", "hit me", "punched", "kicked", "injured", "injury", "blood", "wound", "bruise", "kupigwa", "pigwa", "mapigo", "jeraha"],
  sexual_violence: ["rape", "raped", "sexual assault", "molest", "indecent", "defile"],
  domestic_violence: ["husband", "wife", "partner", "boyfriend", "girlfriend", "spouse", "marriage", "at home", "domestic", "relative", "brother", "father"],
  fraud: ["scam", "scammed", "fraud", "fake", "con", "conned", "pretence", "pretext", "cheated", "advance fee", "con artist", "agiza", "kudanganya"],
  cybercrime: ["hacked", "hack", "phishing", "sim swap", "account", "password", "online", "website", "email", "whatsapp", "instagram", "facebook", "cyber", "otp"],
  corruption_bribery: ["bribe", "bribery", "corrupt", "kitu kidogo", "chai", "facilitation", "pay to release", "demanded money", "under the table", "rushwa"],
  police_misconduct: ["police", "officer", "constable", "station", "ocpd", "obi", "custody", "cell", "torture", "harassed by officer", "polisi", "karakor"] ,
  other: [],
};

CATEGORY_KEYWORDS.sexual_violence = ["rape", "raped", "sexual assault", "sexual", "molest", "indecent", "defile", "without consent"];

function scoreCategories(text: string): Record<CaseCategory, number> {
  const lower = text.toLowerCase();
  const scores = {} as Record<CaseCategory, number>;
  for (const cat of Object.keys(CATEGORY_KEYWORDS) as CaseCategory[]) {
    let score = 0;
    for (const kw of CATEGORY_KEYWORDS[cat]) {
      if (lower.includes(kw)) score += kw.length >= 5 ? 2 : 1;
    }
    scores[cat] = score;
  }
  return scores;
}

export function generateCaseAssessment(input: AssessmentInput): AssessmentPayload {
  const scores = scoreCategories(`${input.category} ${input.description}`);
  const ranked = (Object.entries(scores) as [CaseCategory, number][]).sort((a, b) => b[1] - a[1]);
  const topScore = ranked[0]?.[1] ?? 0;

  // Deterministic rule: a different category is only suggested when keyword evidence is meaningful.
  let suggestedCategory: CaseCategory = input.category;
  let classificationRationale: string;
  if (topScore >= 3 && ranked[0][0] !== input.category) {
    suggestedCategory = ranked[0][0];
    const matched = CATEGORY_KEYWORDS[suggestedCategory].filter((kw) =>
      input.description.toLowerCase().includes(kw),
    );
    classificationRationale = `Keyword retrieval suggests "${CATEGORY_LABELS[suggestedCategory]}" (${matched
      .slice(0, 4)
      .join(", ")}) over the reporter-selected "${CATEGORY_LABELS[input.category]}". Confidence is heuristic; an officer must confirm.`;
  } else {
    const matched = CATEGORY_KEYWORDS[input.category].filter((kw) =>
      input.description.toLowerCase().includes(kw),
    );
    classificationRationale =
      matched.length > 0
        ? `Reporter-selected category "${CATEGORY_LABELS[input.category]}" is consistent with terms found in the description (${matched
            .slice(0, 4)
            .join(", ")}).`
        : `No strong keyword pattern overrode the reporter-selected category "${CATEGORY_LABELS[input.category]}". Category kept as selected pending officer review.`;
  }

  // Retrieve only from the curated knowledge base — never generate free-text citations.
  const referenceSources = new Map<string, (typeof LEGAL_KNOWLEDGE_BASE)[number]>();
  for (const src of LEGAL_KNOWLEDGE_BASE) {
    if (src.categories.includes(suggestedCategory)) referenceSources.set(src.id, src);
    else if (suggestedCategory !== input.category && src.categories.includes(input.category)) {
      referenceSources.set(src.id, src);
    }
  }
  if (suggestedCategory !== "sexual_violence") {
    const general = LEGAL_KNOWLEDGE_BASE.find((s) => s.id === "cok-art-47-48");
    if (general && referenceSources.size < 6) referenceSources.set(general.id, general);
  }

  const legalReferences: LegalReference[] = Array.from(referenceSources.values())
    .slice(0, 6)
    .map((src) => ({
      source_id: src.id,
      title: src.title,
      authority: src.authority,
      section: src.section,
      section_title: src.section_title,
      url: src.url,
      excerpt_type: src.excerpt_type,
      excerpt: src.excerpt,
      why_relevant: src.applicability_note,
    }));

  // Information-gap detection based on structured fields + text signals.
  const desc = input.description.toLowerCase();
  const missing: string[] = [];

  if (!input.location || input.location.trim().length < 5) {
    missing.push("Precise incident location (street, landmark, estate or county ward) is missing or too general.");
  }
  if (input.incidentDatetime && new Date(input.incidentDatetime).getTime() > Date.now() - 60 * 60 * 1000) {
    missing.push("Incident date/time is very close to now or unclear — confirm exact time window of occurrence.");
  }
  const incidentAgeDays = (Date.now() - new Date(input.incidentDatetime).getTime()) / 864e5;
  if (incidentAgeDays > 30) {
    missing.push(`Report was submitted ${Math.round(incidentAgeDays)} days after the incident date — record any earlier report numbers, OB numbers or reasons for delayed reporting.`);
  }
  if (!/(witness|saw|bystander|neighbour|neighbor|co-worker|colleague)/.test(desc)) {
    missing.push("Witnesses or persons nearby: whether anyone saw or heard the incident and how to reach them.");
  }
  if (input.documentCount === 0) {
    missing.push("Supporting documents: no files attached yet (receipts, photos, screenshots, medical notes or reference documents where applicable).");
  }

  if (["theft", "robbery"].includes(suggestedCategory)) {
    if (!/(ksh|kes|shilling|value|worth|price|\d{3,})/.test(desc)) {
      missing.push("Estimated value and identifying details (serial numbers, colour, make/model) of property involved.");
    }
    missing.push("Whether the incident has already been recorded at a physical police station (if so, the OB number and date).");
  }
  if (suggestedCategory === "robbery") {
    missing.push("Weapon description, number of attackers, and whether physical force or threats were used immediately before/after taking property.");
  }
  if (["assault", "domestic_violence", "sexual_violence", "police_misconduct"].includes(suggestedCategory)) {
    missing.push("Nature and extent of any injuries and whether medical treatment was sought (only share what the reporter consents to share).");
    missing.push("Relationship between reporter and alleged perpetrator, or how the alleged perpetrator can be identified.");
  }
  if (["fraud", "cybercrime", "corruption_bribery"].includes(suggestedCategory)) {
    missing.push("Payment or communication trail: M-Pesa/bank transaction reference codes, phone numbers, account handles, email addresses or messages (upload unedited screenshots).");
    if (!/(\d{8,12}|mpesa|m-pesa|reference|transaction code)/.test(desc)) {
      missing.push("Specific transaction codes, dates and amounts (no transaction reference pattern was detected in the text).");
    }
  }
  if (suggestedCategory === "corruption_bribery") {
    missing.push("Exact office/station, date, and specific demand or advantage requested (amount, items or favours) and by whom.");
  }

  // Procedural suggestions tied to retrieved sources + general handling hygiene.
  const actions: string[] = [];
  for (const src of Array.from(referenceSources.values())) {
    if (src.categories.includes(suggestedCategory) && !actions.includes(src.procedural_step)) {
      actions.push(src.procedural_step);
    }
  }
  actions.push("Officer to independently verify facts and interview the reporter before making any intake decision (accept, request information, or refer).");
  if (["cybercrime", "fraud", "robbery", "theft"].includes(suggestedCategory)) {
    actions.push("Assess promptly whether nearby CCTV, telecom or mobile-money records need lawful preservation before routine retention expiry.");
  }
  if (suggestedCategory === "corruption_bribery") {
    actions.push("Supervisor review recommended to assess whether institutional conflict-of-interest rules require referral to EACC or another competent agency.");
  }
  if (suggestedCategory === "police_misconduct") {
    actions.push("Supervisor review recommended to assess independent oversight channels (including IPOA jurisdiction) and prevent conflicts in internal investigation.");
  }

  // Progress comparison against handling targets.
  const target = input.handlingTarget ?? DEFAULT_HANDLING_TARGETS[input.category];
  const now = Date.now();
  const ageHours = (now - new Date(input.createdAt).getTime()) / 36e5;
  const historyCount = input.statusHistory.length;
  const isOpen = !["closed", "referred"].includes(input.status);
  const reviewOverdue = isOpen && (input.status === "submitted" || input.status === "under_review") && ageHours > target.review_due_hours;
  const resolutionOverdue = isOpen && ageHours > target.resolution_due_hours;


  const progressParts: string[] = [
    `Current status: ${STATUS_LABELS[input.status as CaseStatus] ?? input.status}.`,
    `Time since submission: ${Math.round(ageHours)} hours (review target: ${target.review_due_hours}h; resolution target: ${target.resolution_due_hours}h).`,
    `${historyCount} timestamped status ${historyCount === 1 ? "entry" : "entries"} recorded.`,
  ];
  if (reviewOverdue) {
    progressParts.push("FLAG: Review interval target has been exceeded without moving past initial review — supervisor attention recommended.");
  }
  if (resolutionOverdue) {
    progressParts.push("FLAG: Resolution interval target exceeded — case is overdue under configured rules.");
  }
  if (!reviewOverdue && !resolutionOverdue && isOpen) {
    progressParts.push("Recorded progress is within the configured time targets so far. Note: meeting timing targets does not evaluate investigation quality.");
  }
  if (input.status === "awaiting_information") {
    progressParts.push("Case is waiting on reporter-supplied information; officer should specify exactly what is needed in public updates.");
  }

  const summary = `Advisory assessment for a report filed under "${CATEGORY_LABELS[input.category]}" (suggested working classification: "${CATEGORY_LABELS[suggestedCategory as CaseCategory] ?? suggestedCategory}"). ${legalReferences.length} provision reference(s) were retrieved from the curated Kenyan legal knowledge base, ${missing.length} potential information gap(s) were flagged, and progress was compared against configured handling targets. All outputs are advisory and require authorized human review.`;

  const limitations =
    "LIMITATIONS — READ BEFORE RELYING ON THIS REPORT: (1) This assessment is produced by a deterministic keyword-and-rule retrieval engine over a small curated legal knowledge base (not a court ruling or legal opinion). " +
    "(2) Verbatim excerpts are reproduced as labelled; items marked 'summary' are paraphrases and must be checked against the linked official Kenya Law text. " +
    "(3) Retrieval of a legal provision does NOT establish that an offence was committed, that the provision applies to these facts, or that any person is guilty. " +
    "(4) Reporter accounts and uploaded documents have not been independently verified by AI. " +
    "(5) Statutory amendments or court decisions may post-date entries; authorized officers/legal counsel must verify currency and jurisdiction before taking action. " +
    "(6) AI outputs must never be published as official case findings without documented human review.";

  return {
    model_version: KNOWLEDGE_MODEL_VERSION,
    suggested_category: suggestedCategory,
    suggested_subcategory: null,
    classification_rationale: classificationRationale,
    summary,
    legal_references: legalReferences,
    missing_information: missing,
    suggested_actions: actions,
    progress_assessment: progressParts.join(" "),
    limitations,
  };
}
