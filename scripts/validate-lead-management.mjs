import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const page = readFileSync(new URL("../app/lead-management/prototype.tsx", import.meta.url), "utf8");
const fixtures = readFileSync(new URL("../lib/leads/preview-leads.ts", import.meta.url), "utf8");
const css = readFileSync(new URL("../app/lead-management/lead-management.module.css", import.meta.url), "utf8");
const policy = readFileSync(new URL("../lib/leads/lead-management.ts", import.meta.url), "utf8");

const approvedColumns = [
  "Lead ID",
  "Client Name",
  "Lead Status",
  "Lead Owner",
  "Lead Source",
  "Bill Amount",
  "Book Date - Time",
  "Lead Notes",
  "Lead Creation Date",
  "Last Activity",
  "Month",
  "Year",
];

for (const column of approvedColumns) {
  assert.ok(page.includes(column), `Missing approved Lead Management column: ${column}`);
}

for (const view of ["Residential", "Commercial", "Total Leads"]) {
  assert.ok(page.includes(`\"${view}\"`), `Missing Lead Management view: ${view}`);
}

for (let index = 1; index < approvedColumns.length; index += 1) {
  assert.ok(
    page.indexOf(`\"${approvedColumns[index - 1]}\"`) < page.indexOf(`\"${approvedColumns[index]}\"`),
    `${approvedColumns[index]} must follow ${approvedColumns[index - 1]}`,
  );
}

for (const metric of ["Total Leads", "New Leads", "Approved Leads", "Rejected Leads", "Nurture Leads", "Assigned Leads"]) {
  assert.ok(page.includes(metric), `Missing period summary: ${metric}`);
}

assert.ok(page.includes("Generate Report"), "The register must generate a report from the filtered lead set");
assert.ok(page.includes("Adjust View"), "The reporting period must apply through Adjust View");
assert.ok(page.includes('type="date"'), "The register must provide a reporting period");
assert.ok(page.includes("Open record"), "Client Name must open the linked client record");
assert.ok(page.includes("Roof Type, Phase Type, Height"), "The view must explain that site detail stays in the linked client record");
assert.ok(page.includes("Lead ID, client, company, phone or email"), "Search must explain the supported lead identifiers");
assert.ok(page.includes("Rep Name"), "Management must be able to filter by rep");
assert.ok(page.includes("<option>All</option>"), "The Rep Name filter must include All");
assert.ok(page.includes('"Vick"'), "The Rep Name filter must include Vick");
for (const control of ["Search Leads", "Rep Name", "From", "To", "Adjust View", "Create Lead", "Clear", "Generate Report"]) {
  assert.ok(page.includes(control), `Missing Lead Management control: ${control}`);
}
const filterPanel = page.slice(page.indexOf("styles.filterPanel"), page.indexOf("styles.actionRow"));
assert.ok(filterPanel.indexOf("Search Leads") < filterPanel.indexOf("From"), "Search Leads must sit above the lower filter row");
assert.ok(filterPanel.indexOf("From") < filterPanel.indexOf("To"), "To must follow From");
assert.ok(filterPanel.indexOf("To") < filterPanel.indexOf("Rep Name"), "Rep Name must follow To");
const actionRow = page.slice(page.indexOf("styles.actionRow"), page.indexOf("styles.resultBar"));
for (const control of ["Adjust View", "Clear", "Generate Report", "Create Lead"]) {
  assert.ok(actionRow.includes(control), `Missing action-grid control: ${control}`);
}
assert.ok(actionRow.indexOf("Adjust View") < actionRow.indexOf("Clear"), "Clear must sit to the right of Adjust View");
assert.ok(actionRow.indexOf("Generate Report") < actionRow.indexOf("Create Lead"), "Create Lead must sit to the right of Generate Report");
assert.ok(page.includes("Need Attention"), "The rep-facing automation label must be Need Attention");
assert.ok(page.includes("Rep Quick Report"), "The rep quick report must remain visible above the lead register");
assert.ok(page.includes("teamAllocationSummary"), "The persistent rep report must include all reps for the applied period");
assert.ok(page.includes("repQuickBoard"), "The rep report must keep the approved team allocation layout");
assert.ok(page.includes("teamRepSlots"), "The rep report must keep the approved rep positions and open user slots");
assert.equal((fixtures.match(/clientName: "Demo (?:Residential|Commercial) \d{2}"/g) ?? []).length, 10, "The preview must include ten clearly generic demonstration leads");
assert.ok(fixtures.includes('clientName: "Demo Residential 07"'), "The default Residential register must contain more than ten rows so internal scrolling can be checked");
assert.ok(!page.includes("See the Whole Picture."), "The redundant top title must stay removed");
assert.ok(!page.includes("globalSearch"), "Lead search belongs in the register controls, not the removed top bar");
assert.ok(css.includes("max-height: 620px") && css.includes("scrollbar-gutter: stable"), "The register must show a ten-row working area before internal scrolling");
assert.ok(css.includes("justify-self: center; align-self: center; color: var(--navy); font-size: 28px; text-align: center;"), "Rep allocation counts must be centred across the complete card");
assert.ok(page.includes("Make the Next Move Count."), "Lead Management must provide the approved hero message");
assert.ok(page.includes("Total Leads and Rep Allocation"), "Total Leads must stay with rep allocation totals");
assert.ok(policy.includes("leadStatusSummary"), "Lead summary totals must use one controlled calculation");
assert.ok(policy.includes("else summary.assigned += 1"), "Every non-terminal lead status must reconcile under Assigned Leads");
assert.ok(policy.includes("getLeadActionFlag"), "Needs Action must come from one controlled automation rule");
assert.ok(policy.includes("Contact deadline required"), "Missing contact time must be flagged safely");
assert.ok(policy.includes("Contact overdue"), "Overdue contact with no activity must be flagged");
assert.ok(page.includes("contactDueAt"), "A management-allocated contact time must appear when Book Date - Time is missing");
assert.ok(page.includes("statusHover"), "Rep allocation cards must provide a lead-status hover view");
assert.ok(policy.includes("lead.leadOwner === viewer.repName"), "Rep visibility must be restricted to allocated leads");
assert.ok(policy.includes('viewer.role === "management"'), "Lead Cost and owner controls must use the management role");
assert.ok(!page.includes("Review Access"), "Internal role review controls must not appear in the management register");
assert.ok(!page.includes("Roof Type</th>"), "Site detail must not become a Lead Management table column");

console.log("Lead Management field, access and reporting contract validated.");

