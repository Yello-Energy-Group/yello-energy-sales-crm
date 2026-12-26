import { previewLeads } from "@/app/lead-management/page";
import { dealWork, dueDealReminders, workLink, type DealWorkItem } from "@/lib/deal-reminders";
import { getLeadActionFlag, visibleLeadsForViewer } from "@/lib/leads/lead-management";
import { loadCreatedRepLeads, loadMissedContactReviews, loadQualifiedLeads, loadRepWorkspace } from "@/lib/leads/rep-workspace-storage";
import { buildNotificationInbox, type Notification } from "@/lib/notifications";
import { applyLeadReactivation, loadPreviewDeals, loadReactivationEvents } from "@/lib/reactivation";
import { loadRepNotes, repNoteLink } from "@/lib/rep-personal-work";

export type DashboardItem = { id: string; title: string; subtitle: string; href: string };
export type DashboardTask = DashboardItem & {
  due?: string;
  done: boolean;
  reminder?: boolean;
  completion?: { kind: "deal"; item: DealWorkItem } | { kind: "personal"; id: string };
};
export type DashboardNote = DashboardItem & { at: string; private: boolean; dealId?: string; personalId?: string; important?: boolean };
export type DashboardMeeting = DashboardItem & { at: string; done: boolean };

export function readRepDashboard(rep: string) {
  const now = Date.now();
  const assignments = loadReactivationEvents();
  const created = loadCreatedRepLeads();
  const stored = loadRepWorkspace();
  const leads = visibleLeadsForViewer(
    [...previewLeads, ...created].map(lead => applyLeadReactivation({ ...lead, ...stored[lead.id] }, assignments)),
    { role: "rep", repName: rep },
  );
  const leadHref = (leadId: string) => "/rep-leads?" + new URLSearchParams({ rep, leadId });
  const dealHref = (dealId: string) => "/deals?" + new URLSearchParams({ rep, dealId });
  const deals = loadPreviewDeals(loadQualifiedLeads(), assignments).filter(deal => deal.rep === rep);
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
      const flag = getLeadActionFlag(lead, new Date(now));
      return flag.needsAction ? [{
        id: "lead:" + lead.id, title: flag.reason, subtitle: lead.clientName, href: leadHref(lead.id),
        due: lead.contactDueAt, done: false,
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
    ...leads.flatMap(lead => lead.bookDateTime ? [{
      id: "lead:" + lead.id, title: lead.clientName, subtitle: "Lead meeting", href: leadHref(lead.id),
      at: lead.bookDateTime, done: false,
    }] : []),
    ...work.flatMap(item => item.calendar ? [{
      id: "deal:" + item.id, title: item.client, subtitle: item.action || "Deal calendar",
      href: workLink(item), at: item.calendar, done: Boolean(item.done),
    }] : []),
  ];
  const meetings = meetingRows.filter(item => Number.isFinite(Date.parse(item.at)))
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));

  const notifications: Notification[] = [
    ...buildNotificationInbox({ role: "Sales Rep", rep },
      leads.filter(lead => lead.id.startsWith("LOCAL-") || lead.contactScheduleSetAt),
      created, assignments, loadMissedContactReviews(), now),
    ...dueDealReminders(rep, now),
    ...personalTasks.filter(note => !note.done && Date.parse(note.dueAt) <= now).map(note => ({
      id: "personal-reminder:" + note.id, title: note.title, message: note.detail, at: note.dueAt, href: repNoteLink(rep, note.id),
    })),
  ];
  notifications.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));

  const approvals = deals.filter(deal => deal.managerApproval).map(deal => ({
    id: deal.id, title: deal.client, subtitle: "No Response review awaiting management", href: dealHref(deal.id),
  }));

  return { now, deals, prospects, work, tasks, notes, meetings, notifications, approvals };
}

export type RepDashboardData = ReturnType<typeof readRepDashboard>;
