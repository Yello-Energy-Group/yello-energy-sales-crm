import type { LeadSummary } from "./leads/lead-management";
import type { MissedContactReview } from "./leads/rep-workspace-storage";
import type { ReactivationEvent } from "./reactivation";

export type InboxViewer = { role: "Administrator" | "Manager" } | { role: "Sales Rep"; rep: string };
export type Notification = {
  id: string;
  title: string;
  message: string;
  at: string;
  href: string;
};

const oneDay = 24 * 60 * 60 * 1000;
const closedLeads = ["Approved", "Qualified", "Nurture", "Rejected"];

export function contactReminderAt(lead: LeadSummary, now: number): string | undefined {
  if (!lead.contactDueAt || lead.leadOwner === "Unassigned" || closedLeads.includes(lead.leadStatus)) return;
  const due = Date.parse(lead.contactDueAt);
  const scheduled = Date.parse(lead.contactScheduleSetAt ?? lead.leadCreationDate);
  const contacted = Date.parse(lead.lastContactAt ?? "");
  if (!Number.isFinite(due) || now < due + oneDay || contacted >= scheduled) return;
  return new Date(due + oneDay).toISOString();
}

function leadLink(viewer: InboxViewer, leadId: string) {
  if (viewer.role !== "Sales Rep") return `/reactivation?leadId=${encodeURIComponent(leadId)}`;
  return `/rep-leads?${new URLSearchParams({ rep: viewer.rep, leadId })}`;
}

export function buildNotificationInbox(
  viewer: InboxViewer,
  leads: LeadSummary[],
  createdLeads: LeadSummary[],
  assignments: ReactivationEvent[],
  reviews: MissedContactReview[],
  now: number,
): Notification[] {
  const items: Notification[] = [];
  const isRep = viewer.role === "Sales Rep";
  if (!isRep) {
    for (const lead of createdLeads) {
      const current = leads.find((item) => item.id === lead.id) ?? lead;
      items.push({
        id: `lead-arrived:${lead.id}`, title: `New lead · ${lead.clientName}`,
        message: current.leadOwner === "Unassigned" ? "Allocate this lead to a rep." : `Assigned to ${current.leadOwner}.`,
        at: lead.leadCreationDate, href: leadLink(viewer, lead.id),
      });
    }
  }

  if (isRep) {
    const seen = new Set<string>();
    for (const event of assignments) {
      const key = `${event.record.kind}:${event.resultId}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (!event.notifyOwner || event.assignedTo !== viewer.rep) continue;
      const href = event.record.kind === "Lead" ? leadLink(viewer, event.resultId)
        : `/deals?${new URLSearchParams({ rep: viewer.rep, dealId: event.resultId })}`;
      items.push({
        id: `assigned:${key}:${event.at}`, title: `${event.record.kind} assigned · ${event.record.client}`,
        message: event.note, at: event.at, href,
      });
    }
  }

  if (viewer.role !== "Administrator") {
    for (const lead of leads) {
      if (isRep && lead.leadOwner !== viewer.rep) continue;
      const at = contactReminderAt(lead, now);
      if (!at) continue;
      items.push({
        id: `contact-overdue:${lead.id}:${lead.contactDueAt}:${lead.leadOwner}`,
        title: `Contact overdue by 24 hours · ${lead.clientName}`,
        message: isRep ? "Contact the client and record the result." : `Check in with ${lead.leadOwner}. Client contact is still outstanding.`,
        at, href: leadLink(viewer, lead.id),
      });
    }
  }

  for (const review of reviews) {
    if (isRep && review.leadOwner === viewer.rep && review.status === "Reason needed") {
      items.push({
        id: `missed:${review.id}`, title: `Missed contact time · ${review.clientName ?? review.leadId}`,
        message: "Record why the contact time was missed.", at: review.detectedAt, href: leadLink(viewer, review.leadId),
      });
    }
    if (viewer.role === "Manager" && review.status === "Pending management review") {
      items.push({
        id: `review:${review.id}`, title: `Review missed contact · ${review.clientName ?? review.leadId}`,
        message: `${review.leadOwner ?? "The rep"} submitted a reason for review.`,
        at: review.submittedAt ?? review.detectedAt, href: "/lead-management#missed-contact-reviews",
      });
    }
  }

  return items.sort((left, right) => Date.parse(right.at) - Date.parse(left.at));
}
