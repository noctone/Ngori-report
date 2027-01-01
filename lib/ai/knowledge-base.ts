export interface LegalSource {
  id: string;
  title: string;
  authority: string;
  revision_date: string;
  section: string;
  section_title: string;
  url: string;
  excerpt_type: "verbatim" | "summary";
  excerpt: string;
  categories: string[];
  procedural_step: string;
  applicability_note: string;
}

/**
 * Limited, human-curated Kenyan legal knowledge base.
 * - `excerpt_type: "verbatim"` entries were checked word-for-word against published statutory text.
 * - `excerpt_type: "summary"` entries describe a verified section heading/provision and are explicitly
 *   labelled summaries (NOT verbatim statutory text). Officers must open the official link to read the law.
 */
export const LEGAL_KNOWLEDGE_BASE: LegalSource[] = [
  {
    id: "cok-art-244",
    title: "Constitution of Kenya, 2010",
    authority: "Republic of Kenya / National Council for Law Reporting (Kenya Law)",
    revision_date: "2010-09-03",
    section: "Article 244",
    section_title: "Principles of policing",
    url: "https://www.kenyalaw.org/lex/actview.xql?actid=Const2010",
    excerpt_type: "summary",
    excerpt:
      "Summary: National Police Service policing is guided by constitutional values including human rights and fundamental freedoms, dignity and respect for the public, and the need to protect life, property and public safety without bias.",
    categories: ["general", "police_misconduct", "robbery", "assault"],
    procedural_step: "Record how constitutional policing principles apply to the handling of this report (non-discrimination, proportionality, respect for complainant dignity).",
    applicability_note: "Establishes general policing standards, not a specific offence or an automatic finding of misconduct.",
  },
  {
    id: "cok-art-49-bail",
    title: "Constitution of Kenya, 2010",
    authority: "Republic of Kenya / Kenya Law",
    revision_date: "2010-09-03",
    section: "Article 49(1)(h)",
    section_title: "Rights of arrested persons — bail or bond",
    url: "https://www.kenyalaw.org/lex/actview.xql?actid=Const2010",
    excerpt_type: "verbatim",
    excerpt: "to be released on bond or bail, on reasonable conditions, pending a charge or trial, unless there are compelling reasons",
    categories: ["procedure", "robbery", "assault", "theft"],
    procedural_step: "Where a suspect is arrested in connection with the incident, remind handling officers to observe constitutional bail/bond rights and statutory detention limits.",
    applicability_note: "Applies to arrested persons; does not direct whether a suspect in this specific case must or should be arrested.",
  },
  {
    id: "cpc-s36-s36a",
    title: "Criminal Procedure Code (Cap. 75)",
    authority: "Republic of Kenya / Kenya Law",
    revision_date: "Revised Edition (verify current consolidated amendments online)",
    section: "Sections 36 and 36A",
    section_title: "Police power to release on bond; court presentation within 24 hours",
    url: "https://kenyalaw.org/akn/ke/act/1930/11",
    excerpt_type: "summary",
    excerpt:
      "Summary: Section 36 governs police release on bond for persons arrested without warrant for certain offences (excluding specified capital/serious offences such as murder, treason and robbery with violence). Section 36A, read with Article 49(1)(f)–(g) of the Constitution, requires presenting an arrested person before court within twenty-four hours (extended periods apply to weekends/public holidays or court absence).",
    categories: ["procedure", "robbery"],
    procedural_step: "If any suspect is taken into custody, record arrest time and confirm compliance with the 24-hour court presentation rule and lawful bail/bond procedures.",
    applicability_note: "Procedural safeguard for custody; consult the current consolidated text for exact exclusions and time computations.",
  },
  {
    id: "cok-art-47-48",
    title: "Constitution of Kenya, 2010",
    authority: "Republic of Kenya / Kenya Law",
    revision_date: "2010-09-03",
    section: "Articles 47 and 48",
    section_title: "Fair administrative action and access to justice",
    url: "https://www.kenyalaw.org/lex/actview.xql?actid=Const2010",
    excerpt_type: "summary",
    excerpt:
      "Summary: Article 47 guarantees the right to fair administrative action that is expeditious, efficient, lawful, reasonable and procedurally fair, and to written reasons where rights or fundamental freedoms are adversely affected. Article 48 secures access to justice for all persons.",
    categories: ["general", "police_misconduct", "other"],
    procedural_step: "Give the reporter clear, reasoned and timely feedback whenever a review decision, information request or closure affects their report.",
    applicability_note: "General administrative-law benchmark for institutional handling, not proof that any specific delay was unlawful.",
  },
  {
    id: "pc-s275",
    title: "Penal Code (Cap. 63)",
    authority: "Republic of Kenya / Kenya Law",
    revision_date: "Revised Edition (verified via Kenya Law consolidated text, 2023)",
    section: "Section 275",
    section_title: "General punishment for theft",
    url: "https://kenyalaw.org/akn/ke/act/1930/10",
    excerpt_type: "verbatim",
    excerpt:
      "Any person who steals anything capable of being stolen is guilty of the felony termed theft and is liable, unless owing to the circumstances of the theft or the nature of the thing stolen some other punishment is provided, to imprisonment for three years.",
    categories: ["theft"],
    procedural_step: "Record an itemized list of allegedly stolen items, estimated values, serial numbers and ownership documents where available.",
    applicability_note: "Retrieved because facts resemble theft; the definition of stealing (s.268) and surrounding facts must be assessed by an officer.",
  },
  {
    id: "pc-s278a",
    title: "Penal Code (Cap. 63)",
    authority: "Republic of Kenya / Kenya Law",
    revision_date: "Revised Edition (verified via Kenya Law consolidated text, 2023)",
    section: "Section 278A",
    section_title: "Stealing motor vehicle",
    url: "https://kenyalaw.org/akn/ke/act/1930/10",
    excerpt_type: "verbatim",
    excerpt:
      "If the thing stolen is a motor vehicle within the meaning of the Traffic Act (Cap. 403), the offender is liable to imprisonment for seven years.",
    categories: ["theft"],
    procedural_step: "If a vehicle or motorcycle is involved, record the registration number, chassis/engine identifiers and last known parking location.",
    applicability_note: "Only applies where the stolen property is a motor vehicle; verify current statutory text on the official link.",
  },
  {
    id: "pc-s295-s296",
    title: "Penal Code (Cap. 63)",
    authority: "Republic of Kenya / Kenya Law",
    revision_date: "Revised Edition (verified via Kenya Law consolidated text, 2023)",
    section: "Sections 295 and 296",
    section_title: "Definition of robbery (s.296(1) sets a 14-year penalty)",
    url: "https://kenyalaw.org/akn/ke/act/1930/10",
    excerpt_type: "verbatim",
    excerpt:
      "Any person who steals anything, and, at or immediately before or immediately after the time of stealing it, uses or threatens to use actual violence to any person or property in order to obtain or retain the thing stolen or to prevent or overcome resistance to its being stolen or retained, is guilty of the felony termed robbery.",
    categories: ["robbery", "theft"],
    procedural_step: "Establish separately (1) whether property was taken and (2) whether violence or threats of violence occurred at or immediately before/after the taking.",
    applicability_note:
      "Aggravated factors (weapon, group, wounding under s.296(2)) require careful human legal assessment. Courts have also scrutinized robbery provision wording in constitutional litigation (e.g. Kaberia) — do not treat this retrieval as a charging decision.",
  },
  {
    id: "pc-s250-s251",
    title: "Penal Code (Cap. 63)",
    authority: "Republic of Kenya / Kenya Law",
    revision_date: "Revised Edition (verified via Kenya Law consolidated text, 2023)",
    section: "Sections 250 and 251",
    section_title: "Common assault; Assault causing actual bodily harm",
    url: "https://kenyalaw.org/akn/ke/act/1930/10",
    excerpt_type: "verbatim",
    excerpt:
      "S.250: Any person who unlawfully assaults another is guilty of a misdemeanour and, if the assault is not committed in circumstances for which a greater punishment is provided in this Code, is liable to imprisonment for one year. S.251: Any person who commits an assault occasioning actual bodily harm is guilty of a misdemeanour and is liable to imprisonment for five years.",
    categories: ["assault", "domestic_violence", "police_misconduct"],
    procedural_step: "Ask whether physical injury occurred and, with the complainant's consent, record availability of a medical examination report or treatment records.",
    applicability_note: "Distinction between s.250 and s.251 turns on proof of actual bodily harm and surrounding circumstances, which AI cannot verify.",
  },
  {
    id: "pc-s322",
    title: "Penal Code (Cap. 63)",
    authority: "Republic of Kenya / Kenya Law",
    revision_date: "Revised Edition (verified via Kenya Law consolidated text, 2023)",
    section: "Section 322",
    section_title: "Handling stolen goods",
    url: "https://kenyalaw.org/akn/ke/act/1930/10",
    excerpt_type: "summary",
    excerpt:
      "Summary: Section 322 criminalizes dishonestly receiving, retaining, or assisting in the retention, removal, disposal or realization of goods that a person knows or has reason to believe are stolen goods (otherwise than in the course of the stealing).",
    categories: ["theft", "robbery"],
    procedural_step: "If the reporter knows where stolen items are being offered for sale, record specific serial numbers, shop names and dates for officer verification.",
    applicability_note: "Knowledge or reasonable belief about stolen status is an evidentiary question for investigators and courts.",
  },
  {
    id: "soa-s3-s5",
    title: "Sexual Offences Act (No. 3 of 2006, Cap. 62A)",
    authority: "Republic of Kenya / Kenya Law",
    revision_date: "Revised Edition 2012 (check Kenya Law for subsequent amendments)",
    section: "Sections 3 and 5",
    section_title: "Rape; Sexual assault",
    url: "https://kenyalaw.org/akn/ke/act/2006/3",
    excerpt_type: "summary",
    excerpt:
      "Summary: Section 3 creates the offence of rape involving non-consensual sexual penetration (with the statutory elements and penalty set out in the Act). Section 5 addresses sexual assault, which covers unlawful sexual penetration or contact acts specified in that section.",
    categories: ["sexual_violence"],
    procedural_step: "Prioritize complainant safety, consent and confidentiality; if the complainant wishes medical care, advise that timely medical examination (and care such as PEP within clinically recommended windows) is available independently of reporting.",
    applicability_note:
      "Sensitive category: restrict document access carefully, avoid unnecessary personal detail in public updates, and treat consent-related facts strictly as matters for trained human investigators.",
  },
  {
    id: "anti-bribery-s5-s6",
    title: "Anti-Bribery Act, 2016 (No. 47 of 2016)",
    authority: "Republic of Kenya / Kenya Law; Ethics and Anti-Corruption Commission (EACC)",
    revision_date: "2016-12-23 (consolidated to 2023-12-11 on Kenya Law)",
    section: "Sections 5 and 6",
    section_title: "Giving a bribe; Receiving a bribe",
    url: "https://kenyalaw.org/akn/ke/act/2016/47/eng@2023-12-11",
    excerpt_type: "summary",
    excerpt:
      "Summary: Section 5 addresses the offence of giving a bribe (offering, promising or giving an advantage in connection with improper performance of a function or activity), and section 6 addresses receiving a bribe. Penalties for individuals are set out in sections 18–19.",
    categories: ["corruption_bribery"],
    procedural_step: "Record the date, approximate time, location or office, exact words used in the request, amount or kind of advantage requested, and whether any payment was made or demanded via mobile money.",
    applicability_note:
      "Retrieval of a bribery provision does not establish an offence. Reports involving public officials may also fall under EACC mandate — officers must consider lawful referral rather than unilateral clearance.",
  },
  {
    id: "cmca-s14",
    title: "Computer Misuse and Cybercrimes Act, 2018 (No. 5 of 2018)",
    authority: "Republic of Kenya / Kenya Law",
    revision_date: "2018 (check Kenya Law for subsequent amendments and court rulings)",
    section: "Section 14",
    section_title: "Unauthorised access",
    url: "https://kenyalaw.org/akn/ke/act/2018/5",
    excerpt_type: "verbatim",
    excerpt:
      "A person who causes, whether temporarily or permanently, a computer system to perform a function, by infringing security measures, with intent to gain access, and knowing such access is unauthorised, commits an offence and is liable on conviction, to a fine not exceeding five million shillings or to imprisonment for a term not exceeding three years, or to both.",
    categories: ["cybercrime"],
    procedural_step: "Preserve original device logs, screenshots with timestamps, suspicious URLs, sender handles and transaction messages without altering original evidence.",
    applicability_note: "Several sections of the CMCA have faced constitutional challenges or amendments over time; confirm current enforceability on Kenya Law before legal reliance.",
  },
  {
    id: "cmca-s26-s27",
    title: "Computer Misuse and Cybercrimes Act, 2018 (No. 5 of 2018)",
    authority: "Republic of Kenya / Kenya Law",
    revision_date: "2018 (check Kenya Law for subsequent amendments and court rulings)",
    section: "Sections 26 and 27",
    section_title: "Computer fraud; Cyber harassment",
    url: "https://kenyalaw.org/akn/ke/act/2018/5",
    excerpt_type: "summary",
    excerpt:
      "Summary: Section 26 addresses computer fraud involving unlawful gain, unlawful loss, or economic benefit through specified computer-related means. Section 27 (cyber harassment) addresses wilful communications known or reasonably expected to cause apprehension of violence, detrimental effects, or specified harmful categories of content.",
    categories: ["cybercrime", "fraud"],
    procedural_step: "Collect M-Pesa or bank transaction reference codes, account numbers, phone numbers used, and full unedited screenshots of messages for officer review.",
    applicability_note: "Statutory amendments and constitutional judgments have affected parts of this Act; legal review against the current Kenya Law text is mandatory.",
  },
  {
    id: "pc-s313-s315",
    title: "Penal Code (Cap. 63)",
    authority: "Republic of Kenya / Kenya Law",
    revision_date: "Revised Edition (verified via Kenya Law consolidated text, 2023)",
    section: "Section 313 (see also ss.312, 315)",
    section_title: "Obtaining by false pretences (cheating under s.315 also relevant)",
    url: "https://kenyalaw.org/akn/ke/act/1930/10",
    excerpt_type: "verbatim",
    excerpt:
      "Any person who by any false pretence, and with intent to defraud, obtains from any other person anything capable of being stolen, or induces any other person to deliver to any person anything capable of being stolen, is guilty of a misdemeanour and is liable to imprisonment for three years.",
    categories: ["fraud"],
    procedural_step: "Record the specific representation made (who said what, when and how), payment trail (M-Pesa/bank references), and any contracts, receipts or agreements.",
    applicability_note: "Civil debt or contractual breach is not automatically criminal fraud; intent to defraud at the time of the representation must be assessed by officers.",
  },
];
