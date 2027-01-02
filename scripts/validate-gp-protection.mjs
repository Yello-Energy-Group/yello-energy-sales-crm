import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const component = await readFile(new URL("../app/gp-protection/gp-control-center.tsx", import.meta.url), "utf8");
const css = await readFile(new URL("../app/gp-protection/gp-protection.module.css", import.meta.url), "utf8");
const page = await readFile(new URL("../app/gp-protection/gp-data.tsx", import.meta.url), "utf8");
const batterySource = JSON.parse(await readFile(new URL("../data/pricing/gp-battery-review.2026-10-22.json", import.meta.url), "utf8"));
const pvSource = JSON.parse(await readFile(new URL("../data/pricing/gp-pv-review.2026-10-22.json", import.meta.url), "utf8"));
const comboSource = JSON.parse(await readFile(new URL("../data/pricing/gp-control-register.2026-10-20.json", import.meta.url), "utf8"));
const cabinetSource = JSON.parse(await readFile(new URL("../data/pricing/cabinet-storage-battery-only.2026-10-24.json", import.meta.url), "utf8"));
const shell = await readFile(new URL("../components/calculator-shell.tsx", import.meta.url), "utf8");
const inventoryCoverage = await readFile(new URL("../data/inventory/commissionable-panels.ts", import.meta.url), "utf8");

for (const label of ["Full GP Price", "Rep GP Price", "Minmum GP Price", "GP Full % Input", "GP Rep % Input", "GP Minimum % Input", "GP Full Value", "GP Low Value", "GP Minimum Value", "Commission Cost", "Battery Cost", "Inverter Cost", "Material Cost", "Other Direct Cost", "Electrician Cost", "Direct Cost", "Federal Battery STCs", "PRCs", "STC Value Retained", "PRC Value", "Total Rebate Retained", "Product Type", "Brand", "Size", "Inventory", "Contractors", "Technicians", "Comms", "STC / PRC", "Cabinet Rules", "Activity Logs", "Review Changes", "Confirm Pricing Update", "ADMINISTRATOR ONLY"]) {
  assert.ok(component.includes(label), `GP Protection is missing: ${label}`);
}
for (const rule of ["Nominal × 90%", "Usable ÷ 4", "Ausgrid Multiplier", "1.04", "Endeavour Multiplier", "1.05", "next available compatible inverter size", "No final Cabinet price is produced until the network is selected", "One compatible inverter for multiple stacks", "inverter quantity remains one", "DELIVERY & LIFTING", "1,200 kg per cabinet", "Unit Lift Weight", "crane or a site forklift"]) assert.ok(component.includes(rule), `Cabinet Rules tab is missing: ${rule}`);
for (const label of ["Matt", "Scott", "James", "Select All", "Base Rate (Battery)", "AC Isolator", "Cable Run Over 5m", "Add New Contractor", "Add New Expense", "Edit Rate", "Last Updated", "Date not recorded", "Rate not supplied"]) {
  assert.ok(component.includes(label), `Contractor rate register is missing: ${label}`);
}
for (const label of ["Anil", "Vinus", "John", "New Guy", "Kush", "Stevan", "EDITABLE TEAM PRESETS", "ONE DAY COST", "SALARY DAILY COST SCHEDULE", "TEAM JOB COST SCHEDULE", "Edit Team Presets", "No. of Days", "Confirm Labour Update", "Confirm Team Presets"]) {
  assert.ok(component.includes(label), `Technician rate register is missing: ${label}`);
}
for (const label of ["MANAGEMENT ONLY · Inventory-linked Comms coverage", "Full Comms", "Rep Comms", "Minimum Comms", "Edit Comms", "Confirm Comms Update", "+ Add New Product", "Cabinet Storage", "PV+Battery", "GP PRICES REQUIRED"]) {
  assert.ok(component.includes(label), `Linked Comms/GP control is missing: ${label}`);
}
for (const label of ["Client Type", "Residential", "Commercial", "Business PRCs", "STC Retained", "PRC Retained", "Required deal inputs pending", "Generate PRC", "Edit STC", "Confirm STC / PRC Update"]) {
  assert.ok(component.includes(label), `Linked STC/PRC control is missing: ${label}`);
}
assert.equal(batterySource.batteries.length, 147, "GP Price Build must contain the 147 reviewed Battery Prices rows only");
assert.ok(batterySource.batteries.every((row) => row.productType === "Battery" && row.sourceSheet === "Battery Prices"), "GP Price Build review data must contain Battery Prices rows only");
assert.deepEqual(batterySource.source.columnHeaders, ["Battery", "Nominal Usage", "No of Battery ", "Size", "Inverter SIze", "Total Cost", "Full GP Price", "Rep GP Price", "Minmum GP Price", "GP Full % Input", "GP Rep % Input", "GP Minimum % Input", "GP Full Value", "GP Low Value", "GP Minimum Value", "Commission Cost", "Battery Cost", "Inverter Cost", "Material Cost", "Other Direct Cost", "Electrician Cost", "Direct Cost", "Federal Battery STCs", "PRCs", "STC Value Retained", "PRC Value", "Total Rebate Retained"], "Battery source headers and order must remain exact");
assert.ok(batterySource.batteries.every((row) => row.sourceColumns && Object.keys(row.sourceColumns).length === 27), "Every Battery Prices row must retain all 27 source columns");
assert.ok(batterySource.batteries.every((row) => row.commsCost === Math.round(row.fullPrice * 0.05 * 100) / 100), "Battery Comms cost must be five percent of Full GP Price");
assert.equal(pvSource.pv.length, 41, "GP Price Build must contain all 41 confirmed PV source rows");
assert.ok(pvSource.pv.every((row) => row.productType === "PV" && row.sourceSheet === "PV Prices"), "PV review data must contain PV Prices rows only");
assert.deepEqual(pvSource.source.sectionHeaders.map((section) => [section.headerRow, section.headers[0]]), [[2, "Trina Panels"], [20, "JA Panels"], [36, "Talesun Panels"]], "PV section headers and source positions must remain exact");
assert.ok(pvSource.pv.every((row) => row.exactSource?.headers.length === 30 && row.exactSource?.values.length === 30), "Every PV row must retain all B:AE source positions, including the blank Q spacer");
assert.equal(comboSource.combos.length, 444, "GP Price Build must contain all 444 controlled Combo rows");
assert.match(page, /rows=\{\[\.\.\.batteryRows, \.\.\.pvRows, \.\.\.comboRows, \.\.\.cabinetRows\]\}/, "GP Price Build must load Battery, PV, Combo and Cabinet source rows");
assert.ok(page.indexOf('"Total Cost", "Extra Cost (PV Inverter Allowance)"') >= 0, "Combo Total Cost must sit immediately beside PV Inverter Allowance");
assert.match(page, /pvDirectExcludingInverter \+ batteryDirectCost \+ pvInverterAllowance/, "Combo Direct Cost must retain the separate PV inverter allowance");
assert.match(component, /Combo Pricing · \{label\}/, "GP Price Build must group Combo pricing by battery brand");
assert.match(component, /<CrmScrollArea[^>]*twentyRowTable[^>]*><table className=\{styles\.gpTable\}/, "Battery GP Price Build must keep both horizontal scrollbars accessible");
assert.match(component, /<CrmScrollArea[^>]*twentyRowTable[^>]*><table className=\{styles\.pvExactTable\}/, "PV GP Price Build must keep both horizontal scrollbars accessible");
assert.match(component, /<CrmScrollArea[^>]*twentyRowTable[^>]*><table className=\{styles\.comboExactTable\}/, "Combo GP Price Build must keep both horizontal scrollbars accessible");
assert.match(component, /Cabinet Solution Pricing · \{label\}/, "GP Price Build must group Cabinet pricing by brand");
assert.match(component, /source rows 3–26/, "Cabinet pricing must identify the current imported source rows");
assert.match(component, /PENDING MANAGEMENT PRICING APPROVAL/, "Imported Cabinet prices must remain visibly pending management approval");
assert.match(component, /priceEditableFields: EditableField\[\] = \["fullPrice", "repPrice", "minimumPrice"\]/, "GP Price Build edits must be limited to the three controlled selling prices");
assert.match(component, /function BatteryPriceSections[\s\S]*?brandRows\.map[\s\S]*?openPriceEditor\(row\)/, "Battery rows must expose Edit Price inside brand sections");
assert.match(component, /pvSections\.map[\s\S]*?openPriceEditor\(row\)/, "PV rows must expose Edit Price");
assert.match(component, /comboSections\.map[\s\S]*?openPriceEditor\(row\)/, "Combo rows must expose Edit Price");
assert.match(component, /cabinetSections\.map[\s\S]*?openPriceEditor\(row\)/, "Cabinet rows must expose Edit Price");
assert.match(component, /batteryOnlySearch \? "Battery Model" : "Brand \/ Model"/, "Battery search must expose the complete model selector consistently");
assert.match(component, /All \$\{availableBrandOptions\.length\} models/, "Battery model selector must make the all-model selection explicit");
for (const label of ["LIVE PRICE IMPACT", "Direct Cost", "Net Cost", "Retained Rebate", "Current Price", "Proposed Price", "Current Margin", "Proposed Margin", "Current GP %", "Proposed GP %"]) {
  assert.ok(component.includes(label), `Protected price editor is missing live comparison field: ${label}`);
}
assert.match(component, /Battery Prices · \{brand\}/, "Battery results must be split into a separate section for each selected brand or model");
assert.match(component, /<th>Edit Price<\/th><th>Last Update<\/th>/, "Every GP Price Build product family must show its last update after the protected edit action");
assert.ok((component.match(/<th>Edit Price<\/th><th>Last Update<\/th>/g) ?? []).length >= 4, "Battery, PV, Combo and Cabinet tables must all show Last Update");
assert.match(component, /function formatRowUpdate[\s\S]*?dateTime\.format/, "Confirmed row updates must display Australian date and time");
assert.match(component, /Time not recorded/, "Imported source dates without a time must not invent one");
assert.match(component, /Full GP, Rep GP and Minimum GP prices can all be adjusted here/, "Every product price editor must expose all three GP tiers");
assert.match(css, /\.gpPriceBuild[^{]*\{[^}]*font-size:var\(--crm-compact-text-size\)/, "GP Price Build must use the shared compact text size");
assert.match(component, /className=\{styles\.gpProtectionWorkspace\}/, "The complete GP Protection workspace must use the readable type baseline");
assert.match(css, /\.gpProtectionWorkspace[\s\S]*?font-size:var\(--crm-compact-text-size\) !important/, "Compact GP Protection copy must use the shared minimum text size");
assert.equal(cabinetSource.source.approvalStatus, "Pending Management Approval", "Cabinet source must not be marked approved during import");
assert.deepEqual(cabinetSource.source.columnHeaders, ["Battery", "Nominal Usage", "No of Battery ", "Size", "Unit Lift Weight (kg)", "Usable Capacity (kWh)", "Inverter SIze", "Total Cost", "Full GP Price", "Rep GP Price", "Minmum GP Price", "GP Full %", "GP Rep %", "GP Minimum %", "GP Full Value", "GP Low Value", "GP Minimum Value", "Commission Cost", "Battery Cost", "Inverter Cost", "Material Cost", "Other Direct Cost", "Electrician Cost", "Direct Cost", "Federal Battery STCs", "PRCs", "STC Value Retained", "PRC Value", "Total Rebate Retained"], "Cabinet source headers and order must match B:AD exactly");
assert.equal(cabinetSource.rows.length, 24, "Cabinet pricing must contain the current 24 source rows only");
assert.deepEqual(cabinetSource.rows.map((row) => row.sourceRow), Array.from({ length: 24 }, (_, index) => index + 3), "Cabinet source row positions must remain 3 through 26");
assert.ok(cabinetSource.rows.every((row) => row.values.length === 29 && row.formattedValues.length === 29), "Every Cabinet row must retain all 29 B:AD source positions");
const goodWe92 = cabinetSource.rows.filter((row) => row.values[0] === "GoodWe" && row.values[1] === 92.1 && row.values[2] === 1);
for (const inverter of ["30 - 3P", "50 - 3P", "80 - 3P", "100 - 3P"]) assert.ok(goodWe92.some((row) => row.values[6] === inverter), `GoodWe 92.1 kWh Cabinet is missing ${inverter}`);
const kstar197 = cabinetSource.rows.filter((row) => row.values[0] === "KSTAR" && row.values[1] === 197.12);
assert.deepEqual(kstar197.map((row) => row.values[6]), ["50 - 3P"], "KSTAR 197.12 kWh must retain only the current source inverter option");
assert.ok(cabinetSource.rows.every((row) => ![261, 204.8].includes(row.values[1])), "Removed BESS5/over-200 nominal source rows must not return during import");
assert.match(page, /cabinet-storage-battery-only\.2026-10-24\.json/, "Cabinet app rows must load the current imported source snapshot");
assert.match(page, /sourceSheet: "Cabinet Storage Battery Only"/, "Cabinet app rows must use the cleaned Cabinet Storage Battery Only sheet as their source");
assert.match(component, /className=\{styles\.cabinetExactTable\}/, "Cabinet GP Price Build must keep both horizontal scrollbars accessible");
assert.match(component, /type="checkbox"/i, "Brand comparison must support multiple selected brands");
assert.match(component, /fullPrice >= repPrice && repPrice >= minimumPrice/, "Protected edit must enforce the GP price hierarchy");
assert.match(component, /localStorage\.setItem\(ACTIVITY_KEY/, "Confirmed changes must write the append-only activity register");
assert.match(component, /localStorage\.setItem\(CONTRACTOR_RATE_KEY/, "Confirmed contractor changes must write protected rates");
assert.match(component, /localStorage\.setItem\(CONTRACTOR_ACTIVITY_KEY/, "Confirmed contractor changes must write the contractor activity register");
assert.match(component, /activeTab !== "contractors"/, "Contractors must not reuse the package search controls");
assert.match(component, /activeTab !== "technicians"/, "Technicians must not reuse the package search controls");
assert.match(component, /Number\(row\.annualSalary \?\? 0\) \/ 52 \/ 5/, "Salary day cost must derive from annual salary, 52 weeks and five working days");
assert.match(component, /row\.gstApplies \? 1\.1 : 1/, "GST must apply only to technicians explicitly marked + GST");
assert.match(component, /Array\.from\(\{ length: 10 \}/, "Technician and team schedules must cover one through ten days");
assert.match(component, /localStorage\.setItem\(TECHNICIAN_TEAM_KEY/, "Confirmed team changes must persist the team presets");
assert.match(component, /base\.commsCost \/ base\.fullPrice/, "Comms must use the approved source-row rate");
assert.match(component, /if \(!override\) return \{ \.\.\.base/, "Unedited GP rows must preserve the uploaded source values exactly");
assert.match(component, /price \* commsRate \/ 100/, "Each Comms amount must derive from its out-of-pocket GP price");
const scrollArea = await readFile(new URL("../components/crm-scroll-area.tsx", import.meta.url), "utf8");
assert.match(scrollArea, /top horizontal scrollbar/, "The shared scroll area must label the top horizontal scrollbar");
assert.match(component, /<CrmScrollArea[^>]*twentyRowTable[^>]*aria-label="Comms criteria"/, "Comms must use the twenty-row vertical scrolling viewport");
assert.doesNotMatch(component, /removeAttribute\("open"\)/, "Search dropdowns must remain open while management selects filters");
assert.match(component, /rows\.filter\(\(row\) => allowedProducts\.includes\(row\.productType\)\)/, "Size choices must depend on the selected Product Type");
assert.match(component, /inventoryCommsCoverage\.filter\(\(item\) => allowedProducts\.includes\(item\.productType\)\)/, "Brand choices must include Inventory-linked products for the selected Product Type");
for (const label of ["Master Activity Log", "GP Price Build", "Inventory", "Contractors", "Technicians", "Comms", "STC / PRC"]) assert.ok(component.includes(label), `Central Activity Logs are missing the ${label} view`);
assert.match(component, /function ActivityLogsWorkspace/, "All GP Protection audit histories must be centralized in one Activity Logs workspace");
assert.match(component, /localStorage\.getItem\(CONTRACTOR_ACTIVITY_KEY\)/, "Central Activity Logs must load contractor history");
assert.match(component, /localStorage\.getItem\(TECHNICIAN_ACTIVITY_KEY\)/, "Central Activity Logs must load technician history");
assert.doesNotMatch(component, /<h3>Comms Activity Log<\/h3>|<h3>STC \/ PRC Activity Log<\/h3>|CONTRACTOR ACTIVITY LOG|TECHNICIAN ACTIVITY LOG/, "Individual pages must not repeat activity logs at the bottom");
assert.match(component, /function StcTable/, "STC/PRC must use its own protected workbench");
assert.match(component, /<CrmScrollArea[^>]*twentyRowTable[^>]*aria-label="STC and PRC register"/, "STC/PRC and Comms must use the twenty-row scrolling workbench");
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
