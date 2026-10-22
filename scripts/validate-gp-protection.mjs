import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const component = await readFile(new URL("../app/gp-protection/gp-control-center.tsx", import.meta.url), "utf8");
const page = await readFile(new URL("../app/gp-protection/page.tsx", import.meta.url), "utf8");
const shell = await readFile(new URL("../components/calculator-shell.tsx", import.meta.url), "utf8");
const inventoryCoverage = await readFile(new URL("../data/inventory/commissionable-panels.ts", import.meta.url), "utf8");

for (const label of ["Full GP Price", "Full GP $", "Full GP %", "Rep GP Price", "Minimum GP Price", "Product Type", "Brand", "Size", "Inventory", "Contractors", "Technicians", "Comms", "STC / PRC", "Activity Logs", "Review Changes", "Confirm Pricing Update", "ADMINISTRATOR ONLY"]) {
  assert.ok(component.includes(label), `GP Protection is missing: ${label}`);
}
for (const label of ["Matt", "Scott", "James", "Select All", "Base Rate (Battery)", "AC Isolator", "Cable Run Over 5m", "Add New Contractor", "Add New Expense", "Edit Rate", "Last Updated", "Date not recorded", "Rate not supplied"]) {
  assert.ok(component.includes(label), `Contractor rate register is missing: ${label}`);
}
for (const label of ["Anil", "Vinus", "John", "New Guy", "Kush", "Stevan", "EDITABLE TEAM PRESETS", "ONE DAY COST", "SALARY DAILY COST SCHEDULE", "TEAM JOB COST SCHEDULE", "Edit Team Presets", "No. of Days", "Confirm Labour Update", "Confirm Team Presets"]) {
  assert.ok(component.includes(label), `Technician rate register is missing: ${label}`);
}
for (const label of ["MANAGEMENT ONLY · Inventory-linked Comms coverage", "Full Comms", "Rep Comms", "Minimum Comms", "Edit Comms", "Confirm Comms Update", "+ Add New Product", "Horizontal table scroll", "Cabinet Storage", "PV+Battery", "GP PRICES REQUIRED"]) {
  assert.ok(component.includes(label), `Linked Comms/GP control is missing: ${label}`);
}
for (const label of ["Client Type", "Residential", "Commercial", "Business PRCs", "STC Retained", "PRC Retained", "Required deal inputs pending", "Generate PRC", "Edit STC", "Confirm STC / PRC Update"]) {
  assert.ok(component.includes(label), `Linked STC/PRC control is missing: ${label}`);
}
for (const sourceField of ["fullGpPriceCents", "repGpPriceCents", "minimumGpPriceCents", "fullGpValueCents", "repGpValueCents", "minimumGpValueCents", "directCostCents", "commissionCents", "electricianCostCents", "technicianCostCents"]) {
  assert.ok(page.includes(sourceField), `GP Protection source mapping is missing: ${sourceField}`);
}
assert.match(component, /type="checkbox"/i, "Brand comparison must support multiple selected brands");
assert.match(component, /parsed\.fullPrice >= parsed\.repPrice && parsed\.repPrice >= parsed\.minimumPrice/, "Protected edit must enforce the GP price hierarchy");
assert.match(component, /localStorage\.setItem\(ACTIVITY_KEY/, "Confirmed changes must write the append-only activity register");
assert.match(component, /localStorage\.setItem\(CONTRACTOR_RATE_KEY/, "Confirmed contractor changes must write protected rates");
assert.match(component, /localStorage\.setItem\(CONTRACTOR_ACTIVITY_KEY/, "Confirmed contractor changes must write the contractor activity register");
assert.match(component, /activeTab !== "contractors"/, "Contractors must not reuse the package search controls");
assert.match(component, /activeTab !== "technicians"/, "Technicians must not reuse the package search controls");
assert.match(component, /Number\(row\.annualSalary \?\? 0\) \/ 52 \/ 5/, "Salary day cost must derive from annual salary, 52 weeks and five working days");
assert.match(component, /row\.gstApplies \? 1\.1 : 1/, "GST must apply only to technicians explicitly marked + GST");
assert.match(component, /Array\.from\(\{ length: 10 \}/, "Technician and team schedules must cover one through ten days");
assert.match(component, /localStorage\.setItem\(TECHNICIAN_TEAM_KEY/, "Confirmed team changes must persist the team presets");
assert.match(component, /override\?\.commsRate \?\? 4/, "Comms must default to four percent");
assert.match(component, /price \* commsRate \/ 100/, "Each Comms amount must derive from its out-of-pocket GP price");
assert.match(component, /function SyncedTableScroll/, "Wide GP tables must have a synchronized top horizontal scrollbar");
assert.match(component, /compactRows/, "Comms must use the twenty-row vertical scrolling viewport");
assert.doesNotMatch(component, /removeAttribute\("open"\)/, "Search dropdowns must remain open while management selects filters");
assert.match(component, /rows\.filter\(\(row\) => allowedProducts\.includes\(row\.productType\)\)/, "Size choices must depend on the selected Product Type");
assert.match(component, /inventoryCommsCoverage\.filter\(\(item\) => allowedProducts\.includes\(item\.productType\)\)/, "Brand choices must include Inventory-linked products for the selected Product Type");
for (const label of ["Master Activity Log", "GP Price Build", "Inventory", "Contractors", "Technicians", "Comms", "STC / PRC"]) assert.ok(component.includes(label), `Central Activity Logs are missing the ${label} view`);
assert.match(component, /function ActivityLogsWorkspace/, "All GP Protection audit histories must be centralized in one Activity Logs workspace");
assert.match(component, /localStorage\.getItem\(CONTRACTOR_ACTIVITY_KEY\)/, "Central Activity Logs must load contractor history");
assert.match(component, /localStorage\.getItem\(TECHNICIAN_ACTIVITY_KEY\)/, "Central Activity Logs must load technician history");
assert.doesNotMatch(component, /<h3>Comms Activity Log<\/h3>|<h3>STC \/ PRC Activity Log<\/h3>|CONTRACTOR ACTIVITY LOG|TECHNICIAN ACTIVITY LOG/, "Individual pages must not repeat activity logs at the bottom");
assert.match(component, /function StcTable/, "STC/PRC must use its own protected workbench");
assert.match(component, /<SyncedTableScroll compactRows>/, "STC/PRC and Comms must use the twenty-row scrolling workbench");
assert.match(component, /rebateValue, updatedOn: occurredAt/, "Confirmed STC/PRC changes must update the controlled retained value with a timestamp");
assert.match(component, /clientType === "Business PRCs"/, "Only the Business PRCs client type may enable PRC actions");
assert.match(component, /showAll=\{false\}/, "Client Type must offer only the three approved choices without an All option");
assert.doesNotMatch(component, /Enable Certificate/, "STC\/PRC search must not duplicate Client Type with a certificate selector");
assert.match(component, /row\.productType !== "PV"/, "PRC results must exclude PV-only rows");
assert.match(component, /setDraftProducts\(\[\]\); setDraftBrands\(\[\]\); setDraftSizes\(\[\]\)/, "Clear must empty every selected search value");
assert.match(component, /draftProducts\.length \? draftProducts : productOptions/, "Submit must populate results when Product Type is blank");
assert.match(component, /draftBrands\.length \? draftBrands : \[\.\.\.new Set\(\[\.\.\.productRows\.flatMap/, "Submit must populate product-relevant Inventory coverage when Brand is blank");
assert.match(page, /inventoryCommsCoverage=\{inventoryCommsCoverage\}/, "GP Protection must receive the Inventory Comms coverage register");
for (const productId of ["panel-ae-440", "panel-jinko-475", "panel-dmegc-475"]) assert.ok(inventoryCoverage.includes(productId), `Inventory Comms coverage is missing ${productId}`);
const commsTable = component.slice(component.indexOf("function CommsTable"), component.indexOf("function SourceTable"));
assert.ok(!commsTable.includes("Total Direct Cost"), "Comms view must not show Total Direct Cost");
assert.ok(!commsTable.includes("Net Cost"), "Comms view must not show Net Cost");
const stcTable = component.slice(component.indexOf("function StcTable"), component.indexOf("function SourceTable"));
assert.ok(!stcTable.includes("<th>Status</th>"), "STC/PRC view must not show a Status column");
assert.ok(!stcTable.includes("<th>Source</th>"), "STC/PRC view must not show a Source column");
assert.match(stcTable, /STC Retained<\/th><th>PRC Retained/, "STC and PRC must be separate columns");
assert.match(component, /setAppliedProducts\(products\)/, "Submit must apply the selected product filters");
assert.match(component, /setAppliedBrands\(brands\)/, "Submit must apply the selected brand filters");
assert.match(component, /setAppliedSizes\(sizes\)/, "Submit must apply the selected size filters");
assert.match(component, /showCalculatorTabs=\{false\}/, "GP Protection must hide calculator navigation");
assert.match(component, /accessLabel="Administrator"/, "GP Protection must show Administrator access");
assert.match(shell, /showCalculatorTabs &&/, "Calculator shell must support page-specific tab removal");

console.log("GP Protection validation passed.");
