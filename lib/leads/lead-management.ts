import { contractSystemTypes } from "../product-system-groups.mjs";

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
  leadNumber?: string;
  dealNumber?: string;
  id: string;
  leadCost: number;
  leadOwner: string;
  leadStatus: LeadStatus;
  leadType: string;
  leadRelationship?: LeadRelationship;
  leadSource: string;
  clientName: string;
  location?: string;
  streetAddress?: string;
  suburb?: string;
  postcode?: string;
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
  lastCallAttemptAt?: string;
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
  documentNames?: string[];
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

const sydneyWallTime = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Australia/Sydney",
  year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});
const contactWindowMs = 30 * 60_000;
const closedLeadStatuses = new Set<LeadStatus>(["Approved", "Qualified", "Nurture", "Rejected"]);
const dateOnlyPattern = /^\d{4}-\d{2}-\d{2}$/;

export function isContactDateOnly(value: string) {
  return dateOnlyPattern.test(value);
}

export function sydneyContactTime(value: string): number {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) {
    return /(?:Z|[+-]\d{2}:?\d{2})$/i.test(value) ? Date.parse(value) : NaN;
  }
  for (const offset of ["+11:00", "+10:00"]) {
    const instant = new Date(value + offset);
    if (Number.isFinite(instant.getTime()) && sydneyWallTime.format(instant).replace(" ", "T") === value) return instant.getTime();
  }
  return NaN;
}

export type LeadContactWindow = {
  scheduledFor: string;
  startsAt: number;
  endsAt: number;
  booking: boolean;
};

export function leadContactWindows(lead: LeadSummary): LeadContactWindow[] {
  const windows = new Map<number, LeadContactWindow>();
  const add = (scheduledFor: string | undefined, booking: boolean) => {
    if (!scheduledFor) return;
    const dateOnly = isContactDateOnly(scheduledFor);
    const startsAt = sydneyContactTime(dateOnly ? scheduledFor + "T00:00" : scheduledFor);
    const endsAt = dateOnly ? sydneyContactTime(scheduledFor + "T20:00") : startsAt + contactWindowMs;
    if (Number.isFinite(startsAt) && Number.isFinite(endsAt)) windows.set(startsAt, { scheduledFor, startsAt, endsAt, booking });
  };
  if (!closedLeadStatuses.has(lead.leadStatus)) {
    add(lead.contactDueAt, false);
    if (lead.appointmentType !== "Site Consultation") add(lead.bookDateTime, true);
  }
  return [...windows.values()];
}

export function leadContactWasAttempted(lead: LeadSummary, window: LeadContactWindow, recordedCalls: readonly number[] = []) {
  const scheduledAt = Date.parse(lead.contactScheduleSetAt ?? lead.leadCreationDate);
  const earliest = !window.booking && Number.isFinite(scheduledAt) ? Math.max(window.startsAt, scheduledAt) : window.startsAt;
  return [Date.parse(lead.lastCallAttemptAt ?? ""), Date.parse(lead.lastContactAt ?? ""), ...recordedCalls]
    .some((at) => at >= earliest && at <= window.endsAt);
}

export function missedLeadContactWindows(lead: LeadSummary, now: Date, recordedCalls: readonly number[] = []) {
  return leadContactWindows(lead).filter((window) => window.endsAt <= now.getTime() && !leadContactWasAttempted(lead, window, recordedCalls));
}

export function hasMissedContactDeadline(lead: LeadSummary, now: Date): boolean {
  return missedLeadContactWindows(lead, now).length > 0;
}

export function getLeadActionFlag(lead: LeadSummary, now: Date, recordedCalls: readonly number[] = []): LeadActionFlag {
  if (closedLeadStatuses.has(lead.leadStatus)) return { needsAction: false, reason: "Lead resolved" };

  const open = leadContactWindows(lead).filter((window) => !(Date.parse(lead.lastContactAt ?? "") >= window.startsAt) && !leadContactWasAttempted(lead, window, recordedCalls));
  if (open.some((window) => window.endsAt <= now.getTime())) return { needsAction: true, reason: "Contact overdue" };
  if (open.length) return { needsAction: false, reason: "Contact scheduled" };
  if (lead.lastContactAt || lead.lastCallAttemptAt || recordedCalls.length) return { needsAction: false, reason: "Activity completed" };
  if (lead.bookDateTime && lead.appointmentType === "Site Consultation") return { needsAction: false, reason: "Contact scheduled" };
  return { needsAction: true, reason: "Contact deadline required" };
}

const sydneyDay = new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Sydney", dateStyle: "short" });

export const workQueueSections = ["Overdue", "Due Today", "New Prospects", "Upcoming", "Active Leads"] as const;
export type QueueSection = typeof workQueueSections[number];

export type WorkQueueEntry = {
  lead: LeadSummary;
  section: QueueSection;
  action: string;
  at?: string;
};

export function buildLeadWorkQueue(leads: LeadSummary[], now: Date, recordedCalls: ReadonlyMap<string, readonly number[]> = new Map()): WorkQueueEntry[] {
  const today = sydneyDay.format(now);
  const currentTime = now.getTime();
  const entries: WorkQueueEntry[] = [];

  for (const lead of leads) {
    if (closedLeadStatuses.has(lead.leadStatus)) continue;

    const windows = leadContactWindows(lead).filter((window) => !(Date.parse(lead.lastContactAt ?? "") >= window.startsAt) && !leadContactWasAttempted(lead, window, recordedCalls.get(lead.id)));
    const nextWindow = windows.sort((left, right) => left.endsAt - right.endsAt)[0];
    const bookedAt = Date.parse(lead.bookDateTime ?? "");
    const siteMeeting = lead.appointmentType === "Site Consultation" &&
      (bookedAt >= currentTime || !(Date.parse(lead.contactScheduleSetAt ?? "") > bookedAt || Date.parse(lead.lastContactAt ?? "") >= bookedAt))
      ? bookedAt : NaN;
    const next = Math.min(nextWindow?.endsAt ?? Infinity, Number.isFinite(siteMeeting) ? siteMeeting : Infinity);
    const firstContact = (lead.leadStatus === "New Lead" || lead.leadStatus === "Assigned") &&
      !lead.lastContactAt && !lead.callAttempt;

    if (next < Infinity) {
      const at = new Date(next).toISOString();
      const isSiteMeeting = siteMeeting === next;
      const section = next <= currentTime ? "Overdue"
        : sydneyDay.format(next) === today ? "Due Today"
        : "Upcoming";
      const action = isSiteMeeting ? (next <= currentTime ? "Review appointment" : "Meeting")
        : nextWindow?.booking ? "Call client"
        : lead.nextAction?.trim() || (firstContact ? "Make first contact" : "Follow up");
      entries.push({ lead, at, section, action });
      continue;
    }

    entries.push({ lead, section: firstContact ? "New Prospects" : "Active Leads", action: firstContact ? "Make first contact" : "Schedule follow-up" });
  }

  return entries.sort((left, right) =>
    (left.at ? Date.parse(left.at) : Infinity) - (right.at ? Date.parse(right.at) : Infinity) ||
    Date.parse(left.lead.leadCreationDate) - Date.parse(right.lead.leadCreationDate) ||
    left.lead.clientName.localeCompare(right.lead.clientName));
}

export function lateContactDelay(dueAt: string, actionAt: string) {
  const minutes = Math.max(1, Math.ceil((Date.parse(actionAt) - Date.parse(dueAt)) / 60_000));
  if (minutes < 60) return minutes + (minutes === 1 ? " minute late" : " minutes late");
  const hours = Math.floor(minutes / 60);
  const remaining = minutes % 60;
  return hours + (hours === 1 ? " hour" : " hours") + (remaining ? " " + remaining + " min" : "") + " late";
}

export function canLinkLateContact(dueAt: string, callAt: number, scheduledWindows: readonly LeadContactWindow[]) {
  const cutoff = Date.parse(dueAt);
  return cutoff < callAt && !scheduledWindows.some((window) => window.startsAt >= cutoff && window.startsAt <= callAt);
}

export const LEAD_TYPE_LABEL = "Lead Type";
export const SELF_GENERATED_LEAD_SOURCE = "Yello - Self Generated";
export const selfGeneratedLeadTypes = ["Upgrade", "Referral", "Repeat"] as const;
export const leadRelationships = [...selfGeneratedLeadTypes, "New Client"] as const;
export type LeadRelationship = typeof leadRelationships[number];

export function isSelfGeneratedLeadSource(source?: string) {
  return /^(?:yello\s*[-–—]\s*)?self[\s-]+generated$/i.test(source?.trim() ?? "");
}

export function getLeadSourceType(source?: string, relationship?: string): LeadRelationship | null {
  const value = source?.trim();
  if (!value || /^(unknown|not given|not recorded|unassigned)$/i.test(value)) return null;
  if (!isSelfGeneratedLeadSource(value)) return "New Client";
  return selfGeneratedLeadTypes.find(option => option === relationship) ?? null;
}

export function resolveLeadPrerequisites(values: { systemType?: string; leadSource?: string; leadRelationship?: string; siteType?: string }) {
  const systemType = contractSystemTypes.find(option => option === values.systemType);
  const leadRelationship = getLeadSourceType(values.leadSource, values.leadRelationship);
  const siteType = clientTypes.find(option => option === values.siteType);
  if (systemType && leadRelationship && siteType) return { systemType, leadRelationship, siteType };
}
