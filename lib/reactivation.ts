import { reservedRepNumbers, reserveRepNumber } from "./leads/rep-numbering";
import { crmDateFormatter } from "./crm-date.mjs";
import { users } from "./access-control-data";
import { dealIdForLead, dealOutcomeStorageKey, type StoredDealOutcome } from "./deal-outcome";
import type { LeadSummary } from "./leads/lead-management";
import { type Deal, type DealStage } from "./preview-deals";

const storageKey = "yeg-reactivation-v1";
export const reactivationReps = users
  .filter((user) => user.role === "Sales Rep" && user.stage === "Active")
  .map((user) => ({ id: user.id, name: user.name, shortName: user.name.split(" ")[0] }));

export function previewRepName(name: string | null | undefined) {
  return reactivationReps.find((rep) => rep.shortName === name)?.shortName ?? "Jack";
}

export type ReactivationRecord = {
  kind: "Lead" | "Deal";
  id: string;
  client: string;
  owner: string;
  stage: string;
  leadNumber?: string;
  createdAt?: string;
};

export type ReactivationEvent = {
  record: ReactivationRecord;
  assignedTo: string;
  note: string;
  at: string;
  action: "Reassign" | "Reopen" | "New Deal";
  resultId: string;
  leadNumber?: string;
  notifyOwner?: boolean;
  contactDueAt?: string;
};

export function loadReactivationEvents(): ReactivationEvent[] {
  if (typeof window === "undefined") return [];
  try {
    const events: unknown = JSON.parse(window.localStorage.getItem(storageKey) ?? "[]");
    return Array.isArray(events) ? events : [];
  } catch {
    return [];
  }
}

export function reactivationAction({ kind, stage }: ReactivationRecord): ReactivationEvent["action"] {
  if (kind === "Deal" && stage === "Sale Won") return "New Deal";
  if (["Nurture", "Rejected", "Sale Lost", "Timeframe", "No Response"].includes(stage)) return "Reopen";
  return "Reassign";
}

export async function allocateForReactivation(record: ReactivationRecord, assignedTo: string, note: string, contactDueAt?: string) {
  const rep = reactivationReps.find((person) => person.id === assignedTo);
  if (!rep || !note.trim()) throw new Error("Select a rep and enter a short handover note.");
  return navigator.locks.request("yeg-reactivation-write", async () => {
    const history = loadReactivationEvents();
    const previous = history.find(e => e.record.kind === record.kind && e.resultId === record.id);
    if (previous && previous.assignedTo !== record.owner) throw new Error("The owner changed. Refresh this record.");
    const action = reactivationAction(record);
    if (action === "Reassign" && record.owner === rep.shortName) throw new Error("This record is already assigned to that rep.");
    if (action === "New Deal" && history.some((entry) => entry.record.kind === "Deal" && entry.record.id === record.id && entry.action === "New Deal")) {
      throw new Error("A follow-up deal already exists. Select that deal to reassign it.");
    }
    const at = new Date().toISOString();
    const event: ReactivationEvent = {
      record,
      assignedTo: rep.shortName,
      note: note.trim(),
      at,
      action,
      notifyOwner: true,
      contactDueAt,
      leadNumber: record.kind === "Lead" && record.owner === "Unassigned" ? await reserveRepNumber("L", record.id, rep.shortName, at) : record.leadNumber,
      resultId: action === "New Deal" ? await reserveRepNumber("D", "followup:" + record.id, rep.shortName, at) : record.id,
    };
    window.localStorage.setItem(storageKey, JSON.stringify([event, ...history]));
    return event;
  });
}

export function applyLeadReactivation(lead: LeadSummary, events: ReactivationEvent[]): LeadSummary {
  const latest = events.find((event) => event.record.kind === "Lead" && event.resultId === lead.id);
  if (!latest) return lead;
  const reopened = events.find((event) => event.record.kind === "Lead" && event.resultId === lead.id && event.action === "Reopen");
  const scheduled = events.find((event) => event.record.kind === "Lead" && event.resultId === lead.id && (event.contactDueAt || event.action === "Reopen"));
  const lastUpdate = lead.lastUpdatedAt ?? lead.leadCreationDate;
  return {
    ...lead,
    leadOwner: latest.assignedTo,
    leadNumber: latest.leadNumber ?? lead.leadNumber,
    ...(latest.at >= lastUpdate ? { nextAction: latest.note, lastActivity: "Reactivation assignment", lastUpdatedAt: latest.at } : {}),
    ...(reopened && reopened.at >= lastUpdate ? {
      leadStatus: "Working On It", statusChangedAt: reopened.at,
    } : {}),
    ...(scheduled && scheduled.at >= (lead.contactScheduleSetAt ?? lastUpdate) ? {
      contactDueAt: scheduled.contactDueAt, contactScheduleSetAt: scheduled.contactDueAt ? scheduled.at : undefined,
    } : {}),
  };
}

const dealStages: readonly DealStage[] = ["New Deal", "Project Assessment", "Prepare Proposal", "Proposal Sent", "Follow Up", "Negotiation", "Timeframe", "No Response", "Sale Won", "Sale Lost"];

function applyStoredDealStage(deal: Deal, after = ""): Deal {
  if (typeof window === "undefined") return deal;
  try {
    const saved = JSON.parse(window.localStorage.getItem(dealOutcomeStorageKey(deal.id)) ?? "null") as StoredDealOutcome | null;
    const stage = dealStages.find((item) => item === saved?.dealStage);
    if (stage && saved?.updatedAt && saved.updatedAt > after) {
      const closedAt = stage === "Sale Won" || stage === "Sale Lost" ? saved.updatedAt : undefined;
      return { ...deal, stage, updatedAt: saved.updatedAt, closedAt, wonAt: stage === "Sale Won" ? closedAt : undefined, managerApproval: stage === "No Response" };
    }
  } catch {
    return deal;
  }
  return deal;
}

export function loadPreviewDeals(qualifiedLeads: LeadSummary[], events = loadReactivationEvents()): Deal[] {
  const numbers = reservedRepNumbers();
  const qualifiedDeals: Deal[] = qualifiedLeads.filter((lead) => lead.leadStatus === "Qualified").map((lead) => ({
    id: lead.dealNumber ?? dealIdForLead(lead.id),
    displayNumber: numbers["D:" + lead.id] ?? lead.dealNumber,
    leadId: lead.id,
    createdAt: lead.statusChangedAt,
    client: lead.clientName,
    rep: lead.leadOwner,
    system: lead.systemType || "To be selected",
    value: 0,
    stage: "New Deal",
    progress: 10,
    next: "Start project assessment",
    due: lead.contactDueAt ? crmDateFormatter({ day: "numeric", month: "short", year: "numeric" }).format(new Date(lead.contactDueAt)) : "Follow-up to arrange",
    proposal: "Not started",
    signal: "Qualified lead",
    comms: 0,
    priority: "steady",
    email: lead.email ?? "",
    phone: lead.contact,
    address: lead.location || "Address pending",
    location: lead.location || "Location pending",
    lastConversation: lead.leadNotes || "Qualification recorded",
    assessmentType: lead.siteType === "Commercial" ? "SME - Commercial" : "Residential",
  }));
  const deals = new Map(qualifiedDeals.map((deal) => [deal.id, applyStoredDealStage(deal)]));
  for (const event of [...events].reverse()) {
    if (event.record.kind !== "Deal") continue;
    const source = deals.get(event.record.id);
    if (!source) continue;
    if (event.action === "New Deal") {
      const { client, email, phone, address, location, assessmentType } = source;
      const followUp: Deal = {
        id: event.resultId, createdAt: event.at, relatedDealId: source.id, leadId: source.leadId, client, email, phone, address, location, assessmentType,
        rep: event.assignedTo, system: "To be selected", stage: "New Deal", value: 0, comms: 0,
        progress: 10, next: event.note, due: "Follow-up to arrange", proposal: "Not started",
        signal: "Reactivation", priority: "steady", lastConversation: `Follow-up to ${source.id}`,
      };
      deals.set(followUp.id, applyStoredDealStage(followUp, event.at));
      continue;
    }
    const updated = { ...source, updatedAt: event.at, rep: event.assignedTo, next: event.note };
    if (event.action === "Reopen") {
      updated.stage = "Follow Up";
      updated.due = "Follow-up to arrange";
      updated.managerApproval = false;
    }
    deals.set(source.id, applyStoredDealStage(updated, event.at));
  }
  return [...deals.values()];
}
