export const CLIENT_TYPE_LABEL = "Client Type";
export const clientTypes = ["Residential", "Commercial"] as const;
export type LeadSiteType = typeof clientTypes[number];

export function getLeadLatestUpdate(lastSavedAt: string, missedDetectedAt?: string) {
  return missedDetectedAt && Date.parse(missedDetectedAt) >= Date.parse(lastSavedAt)
    ? { at: missedDetectedAt, missed: true }
    : { at: lastSavedAt, missed: false };
}

export type LeadStatus =
  | "New Lead"
  | "Attempt 1"
  | "Attempt 2"
  | "Attempt 3"
  | "Attempt 4"
  | "Attempted 5+"
  | "Contacted"
  | "Call Back 1"
  | "Call Back 2"
  | "Call Back 3"
  | "Call Back 4+"
  | "Assigned"
  | "Working On It"
  | "Qualified"
  | "No Contact"
  | "Approved"
  | "Nurture"
  | "Rejected";

export const preferredContactMethods = ["Phone", "Email", "SMS"] as const;
export type PreferredContactMethod = typeof preferredContactMethods[number];

export type LeadSummary = {
  id: string;
  leadCost: number;
  leadOwner: string;
  leadStatus: LeadStatus;
  leadType: string;
  leadSource: string;
  clientName: string;
  location?: string;
  companyName?: string;
  businessName?: string;
  position?: string;
  abn?: string;
  systemType?: string;
  appointmentType?: string;
  siteType: LeadSiteType;
  leadCreationDate: string;
  bookDateTime?: string;
  leadNotes: string;
  month: string;
  year: number;
  lastActivity: string;
  lastUpdatedAt?: string;
  nextAction: string;
  statusChangedAt?: string;
  lastContactAt?: string;
  contactDueAt?: string;
  contactScheduleSetAt?: string;
  callAttempt?: number;
  contact: string;
  email?: string;
  contact2?: string;
  email2?: string;
  preferredContactMethod?: PreferredContactMethod;
  billAmount?: number;
  documentsGiven?: number;
};

export type LeadViewer =
  | { role: "management" }
  | { role: "rep"; repName: string };

export function visibleLeadsForViewer(leads: LeadSummary[], viewer: LeadViewer) {
  if (viewer.role === "management") return leads;
  return leads.filter((lead) => lead.leadOwner === viewer.repName);
}

export function canViewLeadCost(viewer: LeadViewer) {
  return viewer.role === "management";
}

export function canChangeLeadOwner(viewer: LeadViewer) {
  return viewer.role === "management";
}

export function leadStatusSummary(leads: LeadSummary[]) {
  const summary = {
    total: leads.length,
    newLeads: 0,
    approved: 0,
    rejected: 0,
    nurture: 0,
    assigned: 0,
  };

  for (const lead of leads) {
    if (lead.leadStatus === "New Lead") summary.newLeads += 1;
    else if (lead.leadStatus === "Approved") summary.approved += 1;
    else if (lead.leadStatus === "Rejected") summary.rejected += 1;
    else if (lead.leadStatus === "Nurture") summary.nurture += 1;
    else summary.assigned += 1;
  }

  return summary;
}

export type LeadActionFlag = {
  needsAction: boolean;
  reason: "Contact deadline required" | "Contact overdue" | "Contact scheduled" | "Activity completed" | "Lead resolved";
};

export function hasMissedContactDeadline(lead: LeadSummary, now: Date): boolean {
  if (!lead.contactDueAt) return false;
  const dueAt = new Date(lead.contactDueAt).getTime();
  if (!Number.isFinite(dueAt) || dueAt >= now.getTime()) return false;
  const scheduledAt = new Date(lead.contactScheduleSetAt || lead.leadCreationDate).getTime();
  const contactedAt = lead.lastContactAt ? new Date(lead.lastContactAt).getTime() : NaN;
  return !(Number.isFinite(contactedAt) && contactedAt >= scheduledAt && contactedAt <= dueAt);
}

export function getLeadActionFlag(lead: LeadSummary, now: Date): LeadActionFlag {
  if (["Approved", "Qualified", "Rejected", "Nurture"].includes(lead.leadStatus)) {
    return { needsAction: false, reason: "Lead resolved" };
  }

  if (!lead.contactDueAt) {
    return { needsAction: true, reason: "Contact deadline required" };
  }

  const createdAt = new Date(lead.leadCreationDate).getTime();
  const activityTimes = [lead.statusChangedAt, lead.lastContactAt]
    .filter((value): value is string => Boolean(value))
    .map((value) => new Date(value).getTime())
    .filter((value) => value > createdAt);

  if (activityTimes.length) {
    return { needsAction: false, reason: "Activity completed" };
  }

  if (new Date(lead.contactDueAt).getTime() <= now.getTime()) {
    return { needsAction: true, reason: "Contact overdue" };
  }

  return { needsAction: false, reason: "Contact scheduled" };
}

