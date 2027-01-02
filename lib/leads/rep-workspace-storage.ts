import type { LeadStatus, LeadSummary } from "./lead-management";

export const REP_WORKSPACE_STORAGE_KEY = "yello-rep-lead-workspace-v1";

export type StoredLeadWorkspace = Pick<LeadSummary, "id" | "clientName" | "contact" | "email" | "leadStatus" | "bookDateTime"> & Partial<Pick<LeadSummary, "leadNumber" | "dealNumber" | "leadOwner" | "leadNotes" | "nextAction" | "lastUpdatedAt" | "lastActivity" | "statusChangedAt" | "location" | "contactDueAt" | "contactScheduleSetAt" | "lastContactAt" | "lastCallAttemptAt" | "callAttempt" | "systemType" | "leadRelationship" | "siteType">>;

export const leadContactMethods = ["Call", "SMS", "Email"] as const;
export type LeadContactMethod = typeof leadContactMethods[number];

export type LeadWorkEntry = { id: string; leadId: string; createdAt: string; kind: "Created" | "Note" | "Status" | "Meeting" | "Call" | "Missed Deadline" | "Late Call" | "Late Contact" | "Follow-up" | "Lead Details"; detail: string; actor?: string; contactMethod?: LeadContactMethod; callOutcome?: string; eventKey?: string };
export type AttributedLeadWorkEntry = LeadWorkEntry & { actor: string };

export function activityResponsible(value: unknown) {
  if (typeof value !== "string") return undefined;
  const name = value.trim();
  return name && !/^(unknown|not recorded|unassigned|—)$/i.test(name) ? name : undefined;
}

function legacyLeadWorkActor(entry: LeadWorkEntry) {
  if (typeof entry.detail !== "string") return undefined;
  if (entry.kind === "Created") return /^Lead created by ([^·]+) · /.exec(entry.detail)?.[1];
  if (entry.kind === "Meeting") return /^(.+) changed the booking from /.exec(entry.detail)?.[1];
  if (entry.kind === "Status") return /^[^·]+ → [^·]+ · ([^·]+)$/.exec(entry.detail)?.[1];
  if (entry.kind === "Missed Deadline") {
    if (entry.detail.startsWith("Contact due ")) return "System";
    if (entry.detail === "Management reviewed the missed contact reason.") return "Management";
  }
}

export function attributedLeadWorkEntries(entries: readonly LeadWorkEntry[]): AttributedLeadWorkEntry[] {
  return entries.flatMap(entry => {
    const actor = activityResponsible(entry.actor) ?? activityResponsible(legacyLeadWorkActor(entry));
    return actor ? [{ ...entry, actor }] : [];
  });
}

export const LEAD_WORK_ENTRIES_KEY = "yello-rep-lead-work-entries-v1";
export const QUALIFIED_LEADS_KEY = "yello-qualified-leads-v1";
export const CREATED_REP_LEADS_KEY = "yello-created-rep-leads-v1";
export const MISSED_CONTACT_REVIEWS_KEY = "yello-missed-contact-reviews-v1";

export type MissedContactReview = { id: string; leadId: string; dueAt: string; scheduledFor?: string; lateAttemptAt?: string; lateContactAt?: string; detectedAt: string; reason: string; status: "Reason needed" | "Pending management review" | "Reviewed"; leadOwner?: string; clientName?: string; submittedAt?: string; reviewedAt?: string; reviewedBy?: string };

export function uniqueMissedContactReviews(reviews: MissedContactReview[]) {
  const seen = new Set<string>();
  return reviews.filter((item) => { const key = `${item.leadId}:${item.dueAt}`; if (seen.has(key)) return false; seen.add(key); return true; });
}

export function uniqueLeadWorkEntries(entries: LeadWorkEntry[]) {
  const seen = new Set<string>();
  return entries.filter((entry) => {
    if (entry.kind !== "Missed Deadline" || !entry.detail.startsWith("Contact due ")) return true;
    const key = `${entry.leadId}:${entry.detail}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function loadMissedContactReviews(): MissedContactReview[] {
  if (typeof window === "undefined") return [];
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(MISSED_CONTACT_REVIEWS_KEY) ?? "[]");
    return Array.isArray(value) ? uniqueMissedContactReviews(value.filter((item): item is MissedContactReview => Boolean(item && typeof item === "object" && typeof item.leadId === "string" && typeof item.dueAt === "string" && typeof item.status === "string"))) : [];
  } catch { return []; }
}

export function saveMissedContactReviews(reviews: MissedContactReview[]) {
  if (typeof window !== "undefined") window.localStorage.setItem(MISSED_CONTACT_REVIEWS_KEY, JSON.stringify(reviews));
}

// Legacy local preview deals used the trading name for the contact person.
const previewContacts: Record<string, [string,string]> = {
  "LOCAL-JACK-DEAL-2": ["Wattle Creek Joinery","Daniel Walsh"],
  "LOCAL-JACK-DEAL-4": ["Saltbank Print Studio","Mia Reed"],
  "LOCAL-JACK-DEAL-6": ["Amberleaf Kitchens","Sophie Tran"],
  "LOCAL-JACK-DEAL-8": ["Copperfern Bakery","James Patel"],
  "LOCAL-JACK-DEAL-10": ["Eastbank Fabrication","Luke Turner"],
  "LOCAL-JACK-DEAL-13": ["Riverstone Workshop","Sarah Cole"],
  "LOCAL-JACK-DEAL-17": ["Cedar Street Cafe","Alex Morgan"],
};
function previewContact(lead: LeadSummary): LeadSummary {
  const sample = previewContacts[lead.id];
  if (!sample || lead.clientName !== sample[0] || lead.siteType !== "Commercial") return lead;
  return {...lead, clientName:sample[1], businessName:lead.businessName || sample[0]};
}

export function loadCreatedRepLeads(): LeadSummary[] {
  if (typeof window === "undefined") return [];
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(CREATED_REP_LEADS_KEY) ?? "[]");
    return Array.isArray(value) ? value.filter((lead): lead is LeadSummary => Boolean(lead && typeof lead === "object" && typeof lead.id === "string" && typeof lead.clientName === "string" && typeof lead.leadOwner === "string")).map(previewContact) : [];
  } catch { return []; }
}

export function appendCreatedRepLead(lead: LeadSummary) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(CREATED_REP_LEADS_KEY, JSON.stringify([...loadCreatedRepLeads(), lead]));
}

export function loadLeadWorkEntries(): LeadWorkEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(LEAD_WORK_ENTRIES_KEY) ?? "[]");
    return Array.isArray(value) ? value.filter((entry): entry is LeadWorkEntry => Boolean(entry && typeof entry === "object" && typeof entry.leadId === "string" && typeof entry.createdAt === "string")) : [];
  } catch { return []; }
}

export function recordedLeadCalls(entries = loadLeadWorkEntries()) {
  const calls = new Map<string, number[]>();
  for (const entry of entries) {
    if (entry.kind !== "Call") continue;
    const at = Date.parse(entry.createdAt);
    if (!Number.isFinite(at)) continue;
    const dates = calls.get(entry.leadId) ?? [];
    dates.push(at);
    calls.set(entry.leadId, dates);
  }
  return calls;
}

export function appendLeadWorkEntry(entry: AttributedLeadWorkEntry) {
  const actor = activityResponsible(entry.actor);
  if (!actor || typeof window === "undefined") return false;
  const existing = loadLeadWorkEntries();
  if (existing.some((item) => entry.eventKey ? item.eventKey === entry.eventKey || (item.leadId === entry.leadId && item.kind === entry.kind && item.detail === entry.detail) : item.id === entry.id)) return false;
  window.localStorage.setItem(LEAD_WORK_ENTRIES_KEY, JSON.stringify([{ ...entry, actor }, ...existing]));
  return true;
}

export function storedDealNumber(leadId: string): string | undefined {
  if (typeof window === "undefined") return;
  const raw = window.localStorage.getItem(QUALIFIED_LEADS_KEY);
  const saved = raw ? (JSON.parse(raw) as Record<string, LeadSummary>)[leadId] : undefined;
  if (saved?.dealNumber) return saved.dealNumber;
  // Preserve links and activity belonging to deals created before rep numbering.
  if (saved?.leadStatus === "Qualified") return "DEAL-" + (leadId.match(/\d+$/)?.[0] ?? leadId);
}

export function saveQualifiedLead(lead: LeadSummary) {
  if (typeof window === "undefined") return;
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(QUALIFIED_LEADS_KEY) ?? "{}");
    const records = value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, LeadSummary> : {};
    records[lead.id] = { ...lead, dealNumber: storedDealNumber(lead.id) ?? lead.dealNumber };
    window.localStorage.setItem(QUALIFIED_LEADS_KEY, JSON.stringify(records));
  } catch {
    window.localStorage.setItem(QUALIFIED_LEADS_KEY, JSON.stringify({ [lead.id]: lead }));
  }
}

export function loadQualifiedLeads(): LeadSummary[] {
  if (typeof window === "undefined") return [];
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(QUALIFIED_LEADS_KEY) ?? "{}");
    const registeredIds = new Set(loadCreatedRepLeads().map(lead => lead.id));
    return value && typeof value === "object" && !Array.isArray(value)
      ? Object.values(value as Record<string, LeadSummary>).filter(lead => lead?.leadStatus === "Qualified" && registeredIds.has(lead.id)).map(previewContact)
      : [];
  } catch { return []; }
}

export function loadRepWorkspace(): Record<string, StoredLeadWorkspace> {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(window.localStorage.getItem(REP_WORKSPACE_STORAGE_KEY) ?? "{}") as Record<string, StoredLeadWorkspace>;
  } catch {
    return {};
  }
}

export function resolveProfileLead(
  leadId: string,
  previewLeads: LeadSummary[],
  createdLeads: LeadSummary[],
  workspace: Record<string, StoredLeadWorkspace>,
): LeadSummary | StoredLeadWorkspace | undefined {
  const registered = previewLeads.find((lead) => lead.id === leadId) ?? createdLeads.find((lead) => lead.id === leadId);
  const stored = Object.hasOwn(workspace, leadId) ? workspace[leadId] : undefined;
  return registered ? previewContact({ ...registered, ...stored }) : stored;
}

export function saveRepWorkspace(leads: LeadSummary[]) {
  if (typeof window === "undefined") return;
  const stored = Object.fromEntries(leads.map((lead) => [lead.id, {
    id: lead.id,
    ...(lead.leadNumber && { leadNumber: lead.leadNumber }),
    ...(lead.dealNumber && { dealNumber: lead.dealNumber }),
    clientName: lead.clientName,
    leadOwner: lead.leadOwner,
    contact: lead.contact,
    email: lead.email,
    leadStatus: lead.leadStatus,
    bookDateTime: lead.bookDateTime,
    leadNotes: lead.leadNotes,
    nextAction: lead.nextAction,
    lastUpdatedAt: lead.lastUpdatedAt,
    lastActivity: lead.lastActivity,
    statusChangedAt: lead.statusChangedAt,
    location: lead.location,
    contactDueAt: lead.contactDueAt,
    contactScheduleSetAt: lead.contactScheduleSetAt,
    lastContactAt: lead.lastContactAt,
    lastCallAttemptAt: lead.lastCallAttemptAt,
    callAttempt: lead.callAttempt,
    systemType: lead.systemType,
    leadRelationship: lead.leadRelationship,
    siteType: lead.siteType,
  }] satisfies [string, StoredLeadWorkspace]));
  window.localStorage.setItem(REP_WORKSPACE_STORAGE_KEY, JSON.stringify({ ...loadRepWorkspace(), ...stored }));
}

export function updateStoredLead(leadId: string, update: Partial<Pick<StoredLeadWorkspace, "leadStatus" | "bookDateTime">>, fallback?: StoredLeadWorkspace) {
  if (typeof window === "undefined") return;
  const workspace = loadRepWorkspace();
  const existing = workspace[leadId] ?? fallback;
  if (!existing) return;
  workspace[leadId] = { ...existing, ...update };
  window.localStorage.setItem(REP_WORKSPACE_STORAGE_KEY, JSON.stringify(workspace));
}

export function isStoredLeadStatus(value: unknown): value is LeadStatus {
  return typeof value === "string";
}
