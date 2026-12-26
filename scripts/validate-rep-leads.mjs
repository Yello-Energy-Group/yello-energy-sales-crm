import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { getLeadLatestUpdate, hasMissedContactDeadline } from "../lib/leads/lead-management.ts";
import { appendLeadWorkEntry, LEAD_WORK_ENTRIES_KEY, loadLeadWorkEntries, uniqueLeadWorkEntries, uniqueMissedContactReviews } from "../lib/leads/rep-workspace-storage.ts";

const page = readFileSync(new URL("../app/rep-leads/page.tsx", import.meta.url), "utf8");
const policy = readFileSync(new URL("../lib/leads/lead-management.ts", import.meta.url), "utf8");
const storage = readFileSync(new URL("../lib/leads/rep-workspace-storage.ts", import.meta.url), "utf8");
const deals = readFileSync(new URL("../app/deals/deals-workspace.tsx", import.meta.url), "utf8");

for (const status of ["New Lead", "Working On It", "Qualified", "Nurture", "Rejected"]) {
  assert.ok(page.includes(`"${status}"`), `Missing lead status: ${status}`);
}
for (const label of ["Client Name / Contact", "Lead Status", "Lead Source", "Creation Log", "Last Update", "RegisterPeriodSelects", "Created From", "Created To", "Back to Lead Management", "Book in Calendar", "Client Profile", "Conversation Notes / Summary", "Next Action", "Follow-up Date &amp; Time", "Send Reason for Review", "Bring back stage"]) {
  assert.ok(page.includes(label), `Missing lead workspace label: ${label}`);
}
assert.ok(page.includes('className="crm-record-name" onClick={() => openLead(lead)}'));
assert.ok(!page.includes("<span>View Lead</span>") && !page.includes("styles.viewLeadButton"));
assert.ok(page.includes("visibleLeadsForViewer") && policy.includes("lead.leadOwner === viewer.repName"), "Rep scope must remain limited to assigned leads");
assert.ok(page.includes("appendLeadWorkEntry") && storage.includes("[entry, ...existing]"), "Saved lead work must append to its dated history");
assert.ok(page.includes("saveQualifiedLead(updated)") && storage.includes('lead?.leadStatus === "Qualified"') && deals.includes("loadQualifiedLeads()"), "Only qualified leads may feed Deals");
assert.ok(page.includes("saveRepWorkspace") && page.includes("blockedMeetingSlots"), "Booked meetings must remain linked to the lead and block duplicate slots in review state");
assert.ok(page.includes("/client-profile?leadId=${encodeURIComponent(lead.id)}&from=rep-leads"), "Client Profile must have a return path to the lead");
assert.ok(!page.includes("Lead Cost") && !page.includes("Acquisition"), "Rep work area must not expose protected lead cost");
assert.ok(page.includes("length: 10") && page.includes("Call {attempt}"), "Call attempts 1 through 10 must stay under Working On It");
assert.ok(!page.includes("Contact Timing</span>") && page.includes("missedNotifications") && page.includes("missedHistoryEntry"), "Missed contact must surface as a notification and a red latest update, without a separate timing column");
assert.ok(page.includes(">Missed contact time</span>") && !page.includes("Missed contact time · {fullDateTime.format"), "The register's missed-contact label must not repeat its date or time");

const lead = { leadCreationDate: "2026-11-01T09:00:00+11:00", contactScheduleSetAt: "2026-11-01T09:00:00+11:00", contactDueAt: "2026-11-01T12:00:00+11:00" };
assert.equal(hasMissedContactDeadline(lead, new Date("2026-11-01T11:00:00+11:00")), false, "Future contact time is not missed");
assert.equal(hasMissedContactDeadline(lead, new Date("2026-11-01T13:00:00+11:00")), true, "Uncontacted lead becomes overdue");
assert.equal(hasMissedContactDeadline({ ...lead, lastContactAt: "2026-11-01T10:00:00+11:00" }, new Date("2026-11-01T13:00:00+11:00")), false, "Contact within the window is on time");
assert.equal(hasMissedContactDeadline({ ...lead, lastContactAt: "2026-11-01T12:30:00+11:00" }, new Date("2026-11-01T13:00:00+11:00")), true, "A late contact does not erase a missed deadline");

const at = "2026-11-10T05:32:00+11:00";
assert.deepEqual(getLeadLatestUpdate(at, at), { at, missed: true }, "The latest missed event must be flagged for the red register label");
assert.deepEqual(getLeadLatestUpdate("2026-11-10T06:00:00+11:00", at), { at: "2026-11-10T06:00:00+11:00", missed: false }, "A later saved update replaces the miss in Last Update");
const localItems = new Map();
globalThis.window = { localStorage: { getItem: (key) => localItems.get(key) ?? null, setItem: (key, value) => localItems.set(key, value) } };
const missedEntry = { id: "miss-1", leadId: "PL-1", createdAt: at, kind: "Missed Deadline", detail: "Contact due 10 November 2026 at 5:00 am was missed. Reason and management review required.", eventKey: "missed-contact:PL-1:2026-11-10T05:00:00+11:00" };
assert.equal(appendLeadWorkEntry(missedEntry), true);
assert.equal(appendLeadWorkEntry({ ...missedEntry, id: "miss-2" }), false, "The same missed deadline must not create another activity entry");
assert.equal(loadLeadWorkEntries().length, 1);
assert.equal(JSON.parse(localItems.get(LEAD_WORK_ENTRIES_KEY)).length, 1);
assert.equal(uniqueLeadWorkEntries([missedEntry, { ...missedEntry, id: "legacy-duplicate", eventKey: undefined }]).length, 1, "Older duplicate missed events must display once");
const missedReview = { id: "review-1", leadId: "PL-1", dueAt: "2026-11-10T05:00:00+11:00", detectedAt: at, reason: "", status: "Reason needed" };
assert.equal(uniqueMissedContactReviews([missedReview, { ...missedReview, id: "review-2" }]).length, 1, "One deadline may produce only one review alert");

console.log("Rep Lead register, work area and Qualified-to-Deals handoff validated.");
