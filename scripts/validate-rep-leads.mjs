import assert from "node:assert/strict";
import { dealIdForLead, findWonDeal } from "../lib/deal-outcome.ts";
import { saleSubmissionHref } from "../lib/client-register.ts";
import { scheduleMeetingReminders, updateMeetingReminderLog } from "../lib/meeting-reminders.ts";
import { buildLeadWorkQueue, workQueueSections } from "../lib/leads/lead-management.ts";
import { readFileSync } from "node:fs";
import { canLinkLateContact, getLeadLatestUpdate, hasMissedContactDeadline, lateContactDelay, leadContactWindows, missedLeadContactWindows } from "../lib/leads/lead-management.ts";
import { appendLeadWorkEntry, attributedLeadWorkEntries, LEAD_WORK_ENTRIES_KEY, loadLeadWorkEntries, uniqueLeadWorkEntries, uniqueMissedContactReviews } from "../lib/leads/rep-workspace-storage.ts";

const page = readFileSync(new URL("../app/rep-leads/page.tsx", import.meta.url), "utf8");
const details = readFileSync(new URL("../app/rep-leads/lead-details.tsx", import.meta.url), "utf8");
const policy = readFileSync(new URL("../lib/leads/lead-management.ts", import.meta.url), "utf8");
const storage = readFileSync(new URL("../lib/leads/rep-workspace-storage.ts", import.meta.url), "utf8");
const deals = readFileSync(new URL("../app/deals/deals-workspace.tsx", import.meta.url), "utf8");

for (const status of ["New Lead", "Working On It", "Qualified", "Nurture", "Rejected"]) {
  assert.ok(page.includes(`"${status}"`), `Missing lead status: ${status}`);
}
for (const label of ["Client Name", "Lead ID", "Submit", "Lead Status", "Lead Source", "Creation Log", "Last Update", "Total Leads", "All Months", "Client type totals", "Back to Lead Management", "Book in Calendar", "Conversation Notes / Summary", "Next Action", "Follow-up Date & Time", "Send Reason for Review", "Work Queue"]) {
  assert.ok(page.includes(label), `Missing lead workspace label: ${label}`);
}
assert.ok(!page.includes("Created From") && !page.includes("Created To"));
assert.ok(page.includes('workspace: "calendar"'));
assert.ok(page.includes('className="crm-record-name" onClick={() => openLead(lead)}'));
assert.ok(!page.includes("<span>View Lead</span>") && !page.includes("styles.viewLeadButton"));
assert.ok(page.includes("visibleLeadsForViewer") && policy.includes("lead.leadOwner === viewer.repName"), "Rep scope must remain limited to assigned leads");
assert.ok(page.includes("appendLeadWorkEntry") && storage.includes("[{ ...entry, actor }, ...existing]"), "Saved lead work must append to its dated history");
assert.ok(page.includes("saveQualifiedLead(updated)") && storage.includes('lead?.leadStatus === "Qualified"') && deals.includes("loadQualifiedLeads()"), "Only qualified leads may feed Deals");
assert.ok(page.includes("saveRepWorkspace") && page.includes("blockedMeetingSlots"), "Booked meetings must remain linked to the lead and block duplicate slots in review state");
assert.ok(details.includes("View Client Details") && page.includes("<LeadDetailsPopup") && page.includes("Client Snapshot") && page.includes("Work Lead"), "Lead Management must show client details and work in separate views");
assert.ok(deals.includes("<LeadDetailsPopup"), "Deal Space must show client details without opening Client Profile");
assert.ok(!page.includes("Lead Cost") && !page.includes("Acquisition"), "Rep work area must not expose protected lead cost");
assert.ok(page.includes("length: 10") && page.includes("Call {attempt}"), "Call attempts 1 through 10 must stay under Working On It");
assert.ok(!page.includes("Contact Timing</span>") && page.includes("missedNotifications") && page.includes('action === "missed" && missedReview'), "Missed contact must surface as a notification and a red latest update, without a separate timing column");
assert.ok(page.includes(">Missed contact time</span>") && !page.includes("Missed contact time · {fullDateTime.format"), "The register's missed-contact label must not repeat its date or time");


const now = new Date("2026-12-27T15:25:00Z"); // 28 December in Sydney
const activeLead = { leadStatus: "Working On It", leadCreationDate: "2026-12-27T02:00:00Z", nextAction: "Call back" };
const queue = buildLeadWorkQueue([
  { ...activeLead, id: "late", clientName: "Late", contactDueAt: "2026-12-27T14:45:00Z", bookDateTime: "2026-12-29T05:00:00Z" },
  { ...activeLead, id: "today", clientName: "Today", bookDateTime: "2026-12-28T01:00:00Z" },
  { ...activeLead, id: "new", clientName: "New", leadStatus: "New Lead" },
  { ...activeLead, id: "new-booked", clientName: "Booked new lead", leadStatus: "New Lead", bookDateTime: "2026-12-29T02:00:00Z" },
  { ...activeLead, id: "future", clientName: "Future", contactDueAt: "2026-12-29T04:00:00Z" },
  { ...activeLead, id: "done", clientName: "Done", contactDueAt: "2026-12-27T14:00:00Z", lastContactAt: "2026-12-27T15:15:00Z" },
  { ...activeLead, id: "nurture", clientName: "Nurture", leadStatus: "Nurture", bookDateTime: "2026-12-28T01:00:00Z" },
  { ...activeLead, id: "qualified", clientName: "Qualified", leadStatus: "Qualified", contactDueAt: "2026-12-27T14:00:00Z" },
  { ...activeLead, id: "past-meeting", clientName: "Past", appointmentType: "Site Consultation", bookDateTime: "2026-12-27T14:00:00Z" },
  { ...activeLead, id: "recorded-follow-up", clientName: "Scheduled", appointmentType: "Site Consultation", bookDateTime: "2026-12-27T14:00:00Z", contactScheduleSetAt: "2026-12-27T14:45:00Z", contactDueAt: "2026-12-29T05:00:00Z" },
], now);
assert.deepEqual(workQueueSections, ["Overdue", "Due Today", "New Prospects", "Upcoming", "Active Leads"]);
assert.deepEqual(queue.map(({ lead: record, section }) => [record.id, section]), [
  ["past-meeting", "Overdue"], ["late", "Overdue"], ["today", "Due Today"], ["new-booked", "Upcoming"], ["future", "Upcoming"],
  ["recorded-follow-up", "Upcoming"], ["done", "Active Leads"], ["new", "New Prospects"],
]);
assert.equal(queue.find(entry => entry.lead.id === "past-meeting").action, "Review appointment");
assert.equal(queue.find(entry => entry.lead.id === "done").action, "Schedule follow-up");

const lead = { leadCreationDate: "2026-11-01T09:00:00+11:00", contactScheduleSetAt: "2026-11-01T09:00:00+11:00", contactDueAt: "2026-11-01T12:00:00+11:00" };
assert.equal(hasMissedContactDeadline(lead, new Date("2026-11-01T11:00:00+11:00")), false, "Future contact time is not missed");
assert.equal(hasMissedContactDeadline(lead, new Date("2026-11-01T13:00:00+11:00")), true, "Uncontacted lead becomes overdue");
assert.equal(hasMissedContactDeadline({ ...lead, lastContactAt: "2026-11-01T12:10:00+11:00" }, new Date("2026-11-01T13:00:00+11:00")), false, "Contact within the window is on time");
assert.equal(hasMissedContactDeadline({ ...lead, lastContactAt: "2026-11-01T12:31:00+11:00" }, new Date("2026-11-01T13:00:00+11:00")), true, "A late contact does not erase a missed deadline");

const bookedCall = { ...lead, contactDueAt: undefined, bookDateTime: "2026-11-01T12:00:00+11:00" };
assert.equal(hasMissedContactDeadline(bookedCall, new Date("2026-11-01T12:29:59+11:00")), false);
assert.equal(hasMissedContactDeadline(bookedCall, new Date("2026-11-01T12:30:00+11:00")), true);
assert.equal(hasMissedContactDeadline({ ...bookedCall, lastCallAttemptAt: "2026-11-01T12:30:00+11:00" }, new Date("2026-11-01T12:31:00+11:00")), false);
assert.deepEqual(missedLeadContactWindows(bookedCall, new Date("2026-11-01T13:00:00+11:00"), [Date.parse("2026-11-01T12:25:00+11:00")]), []);
assert.equal(hasMissedContactDeadline({ ...bookedCall, appointmentType: "Site Consultation" }, new Date("2026-11-01T13:00:00+11:00")), false);

for (const [date, utcCutoff] of [["2026-11-01", "2026-11-01T09:00:00.000Z"], ["2026-07-01", "2026-07-01T10:00:00.000Z"]]) {
  const dayOnly = { ...lead, leadCreationDate: "2026-06-30T00:00:00Z", contactScheduleSetAt: undefined, contactDueAt: date };
  assert.equal(new Date(leadContactWindows(dayOnly)[0].endsAt).toISOString(), utcCutoff);
  assert.equal(hasMissedContactDeadline(dayOnly, new Date(Date.parse(utcCutoff) - 1)), false);
  assert.equal(hasMissedContactDeadline(dayOnly, new Date(utcCutoff)), true);
  assert.equal(hasMissedContactDeadline({ ...dayOnly, lastCallAttemptAt: new Date(Date.parse(utcCutoff) - 60_000).toISOString() }, new Date(utcCutoff)), false);
}

const originalCutoff = "2026-11-01T01:30:00.000Z";
const lateCall = "2026-11-01T02:12:00.000Z";
assert.equal(lateContactDelay(originalCutoff, lateCall), "42 minutes late");
assert.equal(canLinkLateContact(originalCutoff, Date.parse(lateCall), []), true);
assert.equal(canLinkLateContact(originalCutoff, Date.parse(lateCall), [{
  scheduledFor: "2026-11-01T02:00:00.000Z", startsAt: Date.parse("2026-11-01T02:00:00.000Z"),
  endsAt: Date.parse("2026-11-01T02:30:00.000Z"), booking: false,
}]), false, "A call for a new booking must not be attributed to an earlier missed deadline");
assert.equal(canLinkLateContact(originalCutoff, Date.parse(originalCutoff), []), false);

const at = "2026-11-10T05:32:00+11:00";
assert.deepEqual(getLeadLatestUpdate(at, at), { at, missed: true }, "The latest missed event must be flagged for the red register label");
assert.deepEqual(getLeadLatestUpdate("2026-11-10T06:00:00+11:00", at), { at: "2026-11-10T06:00:00+11:00", missed: false }, "A later saved update replaces the miss in Last Update");
const localItems = new Map();
globalThis.window = { localStorage: { getItem: (key) => localItems.get(key) ?? null, setItem: (key, value) => localItems.set(key, value) } };
const missedEntry = { id: "miss-1", leadId: "PL-1", createdAt: at, kind: "Missed Deadline", actor: "System", detail: "Contact due 10 November 2026 at 5:00 am was missed. Reason and management review required.", eventKey: "missed-contact:PL-1:2026-11-10T05:00:00+11:00" };
assert.equal(appendLeadWorkEntry(missedEntry), true);
const oldCreation = { ...missedEntry, id: "created", eventKey: undefined, kind: "Created", actor: undefined, detail: "Lead created by Jack · Referral" };
const unattributed = { ...oldCreation, id: "note", kind: "Note", detail: "Conversation with client", actor: "Unknown" };
assert.equal(appendLeadWorkEntry(unattributed), false, "An unattributed new note cannot be saved");
assert.equal(appendLeadWorkEntry({ ...unattributed, actor: " " }), false);
assert.equal(appendLeadWorkEntry(oldCreation), false, "New events must supply the actor explicitly");
assert.deepEqual(attributedLeadWorkEntries([oldCreation, unattributed, { ...missedEntry, actor: undefined }]).map(({ actor }) => actor), ["Jack", "System"]);
assert.equal(appendLeadWorkEntry({ ...missedEntry, id: "miss-2" }), false, "The same missed deadline must not create another activity entry");
assert.equal(loadLeadWorkEntries().length, 1);
assert.equal(JSON.parse(localItems.get(LEAD_WORK_ENTRIES_KEY)).length, 1);
assert.equal(uniqueLeadWorkEntries([missedEntry, { ...missedEntry, id: "legacy-duplicate", eventKey: undefined }]).length, 1, "Older duplicate missed events must display once");
const missedReview = { id: "review-1", leadId: "PL-1", dueAt: "2026-11-10T05:00:00+11:00", detectedAt: at, reason: "", status: "Reason needed" };
assert.equal(uniqueMissedContactReviews([missedReview, { ...missedReview, id: "review-2" }]).length, 1, "One deadline may produce only one review alert");

console.log("Rep Lead register, work area and Qualified-to-Deals handoff validated.");

const booking = {
  id: "meeting-check", title: "Client", href: "/rep-leads?leadId=PL-1", done: false,
  at: "2026-12-28T03:00:00.000Z", bookedAt: "2026-12-28T00:00:00.000Z",
};
const reminderTimes = scheduleMeetingReminders([booking]).map(({ at }) => at);
assert.deepEqual(reminderTimes, ["2026-12-28T02:45:00.000Z", "2026-12-28T03:00:00.000Z"]);
const dateOnlyBooking = { ...booking, id: "date-reminder", dateOnly: true, at: "2026-12-28T09:00:00.000Z" };
assert.deepEqual(scheduleMeetingReminders([dateOnlyBooking]).map(({ at }) => at), ["2026-12-28T08:45:00.000Z", "2026-12-28T09:00:00.000Z"]);
assert.equal(scheduleMeetingReminders([{ ...booking, bookedAt: "2026-12-28T02:53:00.000Z" }]).length, 1);
assert.equal(scheduleMeetingReminders([{ ...booking, done: true }]).length, 0);

const beforeReminder = Date.parse(reminderTimes[0]);
const appointmentStart = Date.parse(reminderTimes[1]);
assert.equal(updateMeetingReminderLog("Reminder Rep", [booking], beforeReminder - 1).posted.length, 0);
assert.equal(updateMeetingReminderLog("Reminder Rep", [booking], beforeReminder).posted.length, 1);
assert.equal(updateMeetingReminderLog("Reminder Rep", [booking], beforeReminder + 1000).posted.length, 1);
assert.equal(updateMeetingReminderLog("Reminder Rep", [booking], appointmentStart).posted.length, 2);
assert.equal(updateMeetingReminderLog("Other Rep", [], appointmentStart).posted.length, 0);
const rescheduled = { ...booking, at: "2026-12-29T03:00:00.000Z" };
const changedLog = updateMeetingReminderLog("Reminder Rep", [rescheduled], appointmentStart + 1000);
assert.equal(changedLog.posted.length, 2, "Rescheduling preserves the history already posted");
assert.ok(changedLog.scheduled.every(({ bookingAt }) => bookingAt === rescheduled.at));

const pipelineDeal = { id: dealIdForLead("PL-68101"), leadId: "PL-68101", rep: "Jack", stage: "New Deal" };
const wonDeal = { ...pipelineDeal, stage: "Sale Won" };
assert.equal(pipelineDeal.id, "DEAL-68101");
assert.equal(saleSubmissionHref(pipelineDeal), undefined);
assert.equal(saleSubmissionHref(wonDeal), "/sales-submission?dealId=DEAL-68101&leadId=PL-68101&rep=Jack");
assert.equal(findWonDeal([pipelineDeal], pipelineDeal.leadId, "Jack"), undefined);
assert.equal(findWonDeal([wonDeal], wonDeal.leadId, "Jay"), undefined);
assert.equal(findWonDeal([wonDeal], wonDeal.leadId, "Jack", "DEAL-MISMATCH"), undefined);
assert.equal(findWonDeal([wonDeal], wonDeal.leadId, "Jack", wonDeal.id), wonDeal);
