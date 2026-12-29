import { dealWork, dueDealReminders, workLink, type DealWorkItem } from "@/lib/deal-reminders";
import { getLeadActionFlag, getLeadSourceType, leadRelationships, isContactDateOnly, leadContactWasAttempted, leadContactWindows, sydneyContactTime, visibleLeadsForViewer } from "@/lib/leads/lead-management";
import { loadCreatedRepLeads, loadLeadWorkEntries, loadQualifiedLeads, loadRepWorkspace, recordedLeadCalls } from "@/lib/leads/rep-workspace-storage";
import { syncMissedLeadContacts } from "@/lib/leads/missed-contact";
import { buildNotificationInbox, rememberClientNotifications, type Notification } from "@/lib/notifications";
import { applyLeadReactivation, loadPreviewDeals, loadReactivationEvents } from "@/lib/reactivation";
import { updateMeetingReminderLog, type MeetingReminderBooking } from "@/lib/meeting-reminders";
import { sydneyRecordDate } from "@/lib/register-period";
import { buildRepLeadFunnel } from "@/lib/leads/rep-lead-funnel";
import { loadRepNotes, repNoteLink } from "@/lib/rep-personal-work";

export type DashboardItem = { id: string; title: string; subtitle: string; href: string };
export type DashboardTask = DashboardItem & {
  due?: string;
  done: boolean;
  reminder?: boolean;
  completion?: { kind: "deal"; item: DealWorkItem } | { kind: "personal"; id: string };
};
export type DashboardNote = DashboardItem & { at: string; private: boolean; dealId?: string; personalId?: string; important?: boolean };
export type DashboardMeeting = DashboardItem & MeetingReminderBooking;

export function readRepDashboard(rep: string) {
  const now = Date.now();
  const assignments = loadReactivationEvents();
  const created = loadCreatedRepLeads();
  const stored = loadRepWorkspace();
  const leadRecords = created.map(lead => ({ ...lead, ...stored[lead.id] }));
  const leads = visibleLeadsForViewer(
    leadRecords.map(lead => applyLeadReactivation(lead, assignments)),
    { role: "rep", repName: rep },
  );
  const missedReviews = syncMissedLeadContacts(leads, new Date(now)).reviews;
  const entries = loadLeadWorkEntries();
  const attempts = recordedLeadCalls(entries);
  const leadHref = (leadId: string) => "/rep-leads?" + new URLSearchParams({ rep, leadId });
  const dealHref = (dealId: string) => "/deals?" + new URLSearchParams({ rep, dealId });
  const qualifiedLeads = loadQualifiedLeads();
  const deals = loadPreviewDeals(qualifiedLeads, assignments).filter(deal => deal.rep === rep);
  const leadFunnel = buildRepLeadFunnel({ rep, leads: leadRecords, qualifiedLeads, assignments, entries, deals, now });
  const leadTypeById = new Map(leadRecords.map(lead => [lead.id, getLeadSourceType(lead.leadSource, lead.leadRelationship)]));
  const month = sydneyRecordDate(new Date(now).toISOString()).slice(0, 7);
  const isThisMonth = (date?: string) => sydneyRecordDate(date).startsWith(month + "-") && Date.parse(date ?? "") <= now;
  const closed = deals.filter(deal => deal.stage === "Sale Won" || deal.stage === "Sale Lost");
  const leadTypeMetrics = leadRelationships.map(type => {
    const assigned = leads.filter(lead => leadTypeById.get(lead.id) === type);
    const closures = closed.filter(deal => deal.leadId && leadTypeById.get(deal.leadId) === type);
    const monthlyClosures = closures.filter(deal => isThisMonth(deal.closedAt ?? deal.wonAt));
    return {
      type,
      leadsOverall: assigned.length,
      leadsThisMonth: assigned.filter(lead => isThisMonth(lead.leadCreationDate)).length,
      overall: { successes: closures.filter(deal => deal.stage === "Sale Won").length, total: closures.length },
      thisMonth: { successes: monthlyClosures.filter(deal => deal.stage === "Sale Won").length, total: monthlyClosures.length },
    };
  });
  const linkedLeads = new Set(deals.map(deal => deal.leadId));
  const prospects = leads.filter(lead => !linkedLeads.has(lead.id) && lead.leadStatus !== "Rejected" && lead.leadStatus !== "Nurture");
  const work = dealWork(rep);
  const personal = loadRepNotes(rep);
  const personalTasks = personal.filter(note => note.kind !== "Note");

  const tasks: DashboardTask[] = [
    ...work.filter(item => item.action).map(item => ({
      id: "deal:" + item.id, title: item.action, subtitle: item.client, href: workLink(item),
      due: item.reminder || item.calendar, done: Boolean(item.done), completion: { kind: "deal" as const, item },
      reminder: Boolean(item.reminder),
    })),
    ...prospects.flatMap(lead => {
      const calls = attempts.get(lead.id);
      const flag = getLeadActionFlag(lead, new Date(now), calls);
      const nextCutoff = Math.min(...leadContactWindows(lead).filter((window) => !leadContactWasAttempted(lead, window, calls)).map(({ endsAt }) => endsAt));
      return flag.needsAction ? [{
        id: "lead:" + lead.id, title: flag.reason, subtitle: lead.clientName, href: leadHref(lead.id),
        due: Number.isFinite(nextCutoff) ? new Date(nextCutoff).toISOString() : undefined, done: false,
      }] : [];
    }),
    ...personalTasks.map(note => ({
      id: "personal:" + note.id, title: note.title, subtitle: note.detail, href: repNoteLink(rep, note.id, note.kind, note.kind === "Reminder" ? "reminders" : "planner"),
      due: note.dueAt, done: note.done, completion: { kind: "personal" as const, id: note.id },
      reminder: note.kind === "Reminder",
    })),
  ];
  const dueTime = (item: DashboardTask) => {
    const time = Date.parse(item.due ?? "");
    return Number.isFinite(time) ? time : Number.MAX_VALUE;
  };
  tasks.sort((a, b) => dueTime(a) - dueTime(b));

  const notes: DashboardNote[] = [
    ...work.filter(item => item.note).map(item => ({
      id: "deal:" + item.id, title: item.client, subtitle: item.note, href: workLink(item),
      at: item.created, private: item.type === "Private Rep Note", dealId: item.dealId,
    })),
    ...personal.filter(note => note.kind === "Note").map(note => ({
      id: "personal:" + note.id, title: note.title, subtitle: note.detail,
      href: repNoteLink(rep, note.id, "Note", note.important ? "important" : "random"),
      at: note.createdAt, private: true, personalId: note.id, important: note.important,
    })),
  ];
  notes.sort((a, b) => b.at.localeCompare(a.at));

  const meetingRows: DashboardMeeting[] = [
    ...leads.flatMap((lead): DashboardMeeting[] => {
      if (lead.leadStatus === "Rejected" || lead.leadStatus === "Nurture") return [];
      const booking = lead.bookDateTime;
      const contact = lead.contactDueAt;
      const latestBooking = entries.find((entry) => entry.leadId === lead.id && entry.kind === "Meeting");
      const bookedStart = booking && !isContactDateOnly(booking) ? sydneyContactTime(booking) : NaN;
      const rows: DashboardMeeting[] = [];
      if (booking) {
        const dateOnly = isContactDateOnly(booking);
        const start = dateOnly ? sydneyContactTime(booking + "T20:00") : bookedStart;
        if (Number.isFinite(start)) rows.push({
          id: "lead:" + lead.id, title: lead.clientName, subtitle: dateOnly ? "Date-only booking" : "Lead meeting",
          href: leadHref(lead.id), at: new Date(start).toISOString(), done: false, dateOnly,
          bookedAt: latestBooking?.createdAt ?? lead.leadCreationDate,
        });
      }
      if (contact) {
        const dateOnly = isContactDateOnly(contact);
        const start = sydneyContactTime(dateOnly ? contact + "T20:00" : contact);
        const overlapsBooking = rows.some(({ at }) => dateOnly
          ? sydneyRecordDate(at) === contact : Date.parse(at) === start);
        if (Number.isFinite(start) && !overlapsBooking) rows.push({
          id: "lead-contact:" + lead.id, title: lead.clientName,
          subtitle: dateOnly ? "Date-only contact" : "Booked follow-up", href: leadHref(lead.id),
          at: new Date(start).toISOString(), done: false, dateOnly, bookedAt: lead.contactScheduleSetAt ?? lead.leadCreationDate,
        });
      }
      return rows;
    }),
    ...work.flatMap(item => item.calendar ? [{
      id: "deal:" + item.id, title: item.client, subtitle: item.action || "Deal calendar",
      href: workLink(item), at: item.calendar, done: Boolean(item.done), bookedAt: item.created,
    }] : []),
  ];
  const meetings = meetingRows.filter(item => Number.isFinite(Date.parse(item.at)))
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));

  const meetingReminders = updateMeetingReminderLog(rep, meetings, now);
  const notifications: Notification[] = [
    ...meetingReminders.posted,
    ...buildNotificationInbox({ role: "Sales Rep", rep },
      leads.filter(lead => lead.id.startsWith("LOCAL-") || lead.contactScheduleSetAt),
      created, assignments, missedReviews, now),
    ...dueDealReminders(rep, now),
    ...personalTasks.filter(note => !note.done && Date.parse(note.dueAt) <= now).map(note => ({
      id: "personal-reminder:" + note.id, title: note.title, message: note.detail, at: note.dueAt, href: repNoteLink(rep, note.id),
    })),
  ];
  notifications.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  rememberClientNotifications(rep, notifications);

  const approvals = deals.filter(deal => deal.managerApproval).map(deal => ({
    id: deal.id, title: deal.client, subtitle: "No Response review awaiting management", href: dealHref(deal.id),
  }));

  return { now, deals, prospects, leadTypeMetrics, leadFunnel, work, tasks, notes, meetings, meetingReminders, notifications, approvals };
}

export type RepDashboardData = ReturnType<typeof readRepDashboard>;
