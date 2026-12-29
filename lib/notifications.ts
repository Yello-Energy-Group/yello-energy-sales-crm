import { missedLeadContactWindows, type LeadSummary } from "./leads/lead-management";
import { recordedLeadCalls, type MissedContactReview } from "./leads/rep-workspace-storage";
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

export function contactReminderAt(lead: LeadSummary, now: number, recordedCalls: readonly number[] = []): string | undefined {
  if (lead.leadOwner === "Unassigned") return;
  const contactWindow = missedLeadContactWindows(lead, new Date(now), recordedCalls)
    .filter(({ startsAt, endsAt }) => now >= endsAt + oneDay && !(Date.parse(lead.lastContactAt ?? "") >= startsAt))
    .sort((left, right) => left.endsAt - right.endsAt)[0];
  return contactWindow ? new Date(contactWindow.endsAt + oneDay).toISOString() : undefined;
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
    const attempts = recordedLeadCalls();
    for (const lead of leads) {
      if (isRep && lead.leadOwner !== viewer.rep) continue;
      const at = contactReminderAt(lead, now, attempts.get(lead.id));
      if (!at) continue;
      items.push({
        id: `contact-overdue:${lead.id}:${at}:${lead.leadOwner}`,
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

const clientNoticeKey = (rep: string) => "yeg-client-notifications-v1:" + encodeURIComponent(rep);

export function clientNotificationReference(href: string) {
  const [path, query] = href.split("?");
  const params = new URLSearchParams(query);
  const id = path === "/rep-leads" ? params.get("leadId") : path === "/deals" ? params.get("dealId") : null;
  if (!id) return undefined;
  return path === "/rep-leads" ? { leadId: id } : { dealId: id };
}

export function loadClientNotifications(rep: string): Notification[] {
  if (typeof window === "undefined") return [];
  try {
    const stored: unknown = JSON.parse(window.localStorage.getItem(clientNoticeKey(rep)) ?? "[]");
    return Array.isArray(stored) ? stored.filter((item): item is Notification =>
      typeof item?.id === "string" && typeof item.title === "string" && typeof item.message === "string" &&
      Number.isFinite(Date.parse(item.at)) && typeof item.href === "string" && Boolean(clientNotificationReference(item.href)),
    ) : [];
  } catch { return []; }
}

export function rememberClientNotifications(rep: string, notices: readonly Notification[]) {
  if (typeof window === "undefined") return;
  const existing = loadClientNotifications(rep);
  const seen = new Set(existing.map(item => item.id));
  const added = notices.filter(item => {
    if (!clientNotificationReference(item.href) || seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
  if (added.length) window.localStorage.setItem(clientNoticeKey(rep), JSON.stringify([...added, ...existing]));
}
