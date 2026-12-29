import type { Deal } from "../preview-deals";
import type { ReactivationEvent } from "../reactivation";
import { sydneyRecordDate } from "../register-period";
import type { LeadSummary } from "./lead-management";
import type { LeadWorkEntry } from "./rep-workspace-storage";

export type LeadFunnelCounts = {
  given: number;
  written: number;
  qualified: number;
  rejected: number;
  sold: number;
};

export const emptyLeadFunnel: LeadFunnelCounts = { given: 0, written: 0, qualified: 0, rejected: 0, sold: 0 };

export function buildRepLeadFunnel({
  rep, leads, qualifiedLeads, assignments, entries, deals, now,
}: {
  rep: string;
  leads: readonly LeadSummary[];
  qualifiedLeads: readonly LeadSummary[];
  assignments: readonly ReactivationEvent[];
  entries: readonly LeadWorkEntry[];
  deals: readonly Deal[];
  now: number;
}) {
  const firstAssigned = new Map<string, string>();
  function recordAssignment(id: string, at: string) {
    if (!Number.isFinite(Date.parse(at)) || Date.parse(at) > now) return;
    const previous = firstAssigned.get(id);
    if (!previous || Date.parse(at) < Date.parse(previous)) firstAssigned.set(id, at);
  }
  for (const lead of leads) {
    if (lead.leadOwner === rep) recordAssignment(lead.id, lead.leadCreationDate);
  }
  for (const event of assignments) {
    if (event.record.kind === "Lead" && event.assignedTo === rep) recordAssignment(event.resultId, event.at);
  }

  const qualified = new Set(qualifiedLeads.filter(lead => lead.leadOwner === rep).map(lead => lead.id));
  const sold = new Set<string>();
  for (const deal of deals) {
    if (deal.rep !== rep || !deal.leadId) continue;
    qualified.add(deal.leadId);
    if (deal.stage === "Sale Won") sold.add(deal.leadId);
  }
  const writtenByRep = new Set(entries.filter(entry => entry.kind === "Created" && (
    entry.actor === rep || (!entry.actor && entry.detail.startsWith(`Lead created by ${rep} ·`))
  )).map(entry => entry.leadId));
  const months = new Map<string, LeadFunnelCounts>();
  const total = { ...emptyLeadFunnel };
  function count(key: keyof LeadFunnelCounts, at: string) {
    const month = sydneyRecordDate(at).slice(0, 7);
    if (!month || Date.parse(at) > now) return;
    const bucket = months.get(month) ?? { ...emptyLeadFunnel };
    bucket[key]++;
    total[key]++;
    months.set(month, bucket);
  }
  const seen = new Set<string>();
  for (const lead of leads) {
    if (seen.has(lead.id)) continue;
    seen.add(lead.id);
    if (writtenByRep.has(lead.id)) count("written", lead.leadCreationDate);
    const assignedAt = firstAssigned.get(lead.id);
    if (!assignedAt) continue;
    count("given", assignedAt);
    if (qualified.has(lead.id)) count("qualified", assignedAt);
    else if (lead.leadStatus === "Rejected" && lead.leadOwner === rep) count("rejected", assignedAt);
    if (sold.has(lead.id)) count("sold", assignedAt);
  }
  return { months, total };
}

export type RepLeadFunnel = ReturnType<typeof buildRepLeadFunnel>;
