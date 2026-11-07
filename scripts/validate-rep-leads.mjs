import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const page = readFileSync(new URL("../app/rep-leads/page.tsx", import.meta.url), "utf8");
const leadForm = readFileSync(new URL("../app/lead-creation/page.tsx", import.meta.url), "utf8");
const policy = readFileSync(new URL("../lib/leads/lead-management.ts", import.meta.url), "utf8");

for (const field of ["Client Name", "Client Details", "Lead Notes", "Lead Source", "Bill Amount", "Documents Given", "Contact Time", "Last Activity", "Next Action"]) {
  assert.ok(page.includes(field), `Missing rep lead field: ${field}`);
}

assert.ok(page.includes("Search My Leads"), "Rep Lead View must include lead search");
assert.ok(page.includes("Created From") && page.includes("Created To"), "Rep Lead View must search the allocated lead set by timeframe");
assert.ok(page.includes("Search Leads") && page.includes("applySearch") && page.includes("appliedDateFrom"), "Search, status and timeframe filters must apply through an explicit Search Leads action");
assert.ok(page.includes("Kanban View") && page.includes("Lead approval Kanban"), "Rep Lead View must provide the approval organizer as a Kanban tab");
assert.ok(page.includes("▦ Calendar") && page.includes("Grid Calendar") && page.includes("Google Calendar sync point"), "Booked leads must be available through the Google-ready grid calendar view");
assert.ok(page.includes('get("view")') && page.includes('setOrganizerView(requestedView as OrganizerView)'), "Rep Calendar deep link must open the requested organizer view");
assert.ok(page.includes('organizerView === "calendar"') && page.includes("← Back to Client Register") && page.includes('href="/client-profile"'), "Calendar view must provide a clear return link to Client Register");
for (const stage of ["New Lead", "Attempt 1", "Attempt 2", "Attempt 3", "Attempt 4", "Attempted 5+", "Contacted", "Call Back 1", "Call Back 2", "Call Back 3", "Call Back 4+", "Nurture", "Approved", "Rejected"]) {
  assert.ok(page.includes(`"${stage}"`), `Missing rep Kanban stage: ${stage}`);
}
assert.ok(page.includes("moveLead") && page.includes("onDrop"), "Kanban must let the rep organise leads between approved stages");
assert.ok(page.includes("Open Activity Log") && page.includes("/client-profile?leadId=${lead.id}&activity=open"), "Lead views must take the rep to the selected Client Profile Activity Log");
for (const meetingView of ["Next Day", "Next 7 Days", "Next 14 Days", "End of Month"]) {
  assert.ok(page.includes(meetingView), `Missing meeting view: ${meetingView}`);
}
assert.ok(page.includes("upcomingMeetings") && page.includes('setOrganizerView("meetings")'), "Upcoming meeting tabs must be a functional organizer view");
assert.ok(page.includes("Book a Meeting") && page.includes('setOrganizerView("book")'), "The organizer must include a dedicated meeting booking tab");
assert.ok(page.includes("blockedMeetingSlots") && page.includes("Confirm Meeting") && page.includes("saveRepWorkspace"), "Meeting booking must show availability, block occupied times and retain the booking with the lead");
assert.ok(page.includes('"08:00"') && page.includes('"19:00"'), "Meeting availability must run from 8:00 AM through 7:00 PM");
assert.ok(page.includes("saveRepWorkspace") && page.includes("leadStatus: nextStatus"), "Kanban stage changes must persist as the lead's current status");
assert.ok(!page.includes("saveContactNote") && !page.includes("Add Contact Note") && !page.includes("notePanel"), "Activity entry must not be duplicated inside the Lead Organizer");
assert.ok(page.includes("slice(0, 7)"), "Rep review view must add seven generic records to the three allocated examples for a ten-lead working view");
assert.ok(page.includes("visibleLeadsForViewer"), "Rep Lead View must use the controlled viewer scope");
assert.ok(policy.includes("lead.leadOwner === viewer.repName"), "Rep scope must restrict records to the allocated owner");
assert.ok(!page.includes("Lead Cost"), "Lead Cost must not be exposed in Rep Lead View");
assert.ok(!page.includes("Acquisition"), "Acquisition details must not be exposed in Rep Lead View");
assert.ok(!page.includes("Rep Quick Report"), "Reporting summary cards do not belong in the simple rep worklist");
assert.ok(!page.includes("My Report"), "Reporting actions belong in the rep reporting area, not the contact worklist");
assert.ok(!page.includes("Lead Owner</th>"), "Lead Owner must not be an editable or working column for reps");
assert.ok(page.includes("/lead-creation?mode=rep"), "Create Own Lead must enter the restricted rep form");
assert.ok(leadForm.includes('const repLeadSources = ["Yello - Referral", "Yello - Self Generated"]'), "Rep creation must allow only referral and self-generated sources");
assert.ok(leadForm.includes("This lead will be allocated to Jack automatically"), "Rep-created leads must be allocated to the signed-in rep");
assert.ok(page.includes("mailto:") && page.includes("tel:"), "Client phone and email must be directly actionable");

console.log("Rep Lead View access, source and contact contract validated.");
