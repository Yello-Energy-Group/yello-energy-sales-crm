import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { calculateContractExtraSummary, calculateDealDiscount } from "../lib/extra-calculations.mjs";
import { resolveProfileLead } from "../lib/leads/rep-workspace-storage.ts";

const demoLeads = [
  { id: "PL-009001", clientName: "Demo Residential 01" },
  { id: "PL-009002", clientName: "Demo Residential 02" },
];
for (const lead of demoLeads) {
  assert.deepEqual(resolveProfileLead(lead.id, demoLeads, [], {}), lead);
}
const createdLead = { id: "LOCAL-01", clientName: "Created lead", location: "Original address" };
const saved = { [createdLead.id]: { id: createdLead.id, clientName: "Updated name" } };
assert.deepEqual(resolveProfileLead(createdLead.id, [], [createdLead], saved), { ...createdLead, clientName: "Updated name" });
assert.deepEqual(resolveProfileLead(createdLead.id, [], [], saved), saved[createdLead.id]);
assert.equal(resolveProfileLead("MISSING-DEMO-LEAD", demoLeads, [], saved), undefined);

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const source = readFileSync(join(root, "app", "client-profile", "page.tsx"), "utf8");
const styles = readFileSync(join(root, "app", "client-profile", "client-profile.css"), "utf8");
const rules = readFileSync(join(root, "docs", "BUSINESS_RULES.md"), "utf8");

for (const label of ["Client", "Project", "Grid", "Documents", "Product", "Price", "Activity Log", "Client Recap"]) {
  assert.ok(source.includes(`short: "${label}"`), `Missing Client Profile tab: ${label}`);
}

for (const registerField of ["Client Name / Lead ID / Contact", "System", "Status", "Creation Date", "Last Notes", "Lead Activity", "View Details"]) {
  assert.ok(source.includes(registerField), `Client register is missing ${registerField}`);
}

assert.ok(source.includes("Profiles are filed under Preferred Name"), "Preferred Name must be the operational profile identity.");
assert.ok(source.includes("Legal Name from the source document"), "Sales Submission must identify the client by verified Legal Name.");
assert.ok(source.includes("clientProfileStorageKey") && source.includes("saveCurrentProfile"), "Review profiles must persist and reopen from the Client register.");
assert.ok(source.includes("registerQuery") && source.includes("filteredRegisterProfiles"), "Client register search must filter profiles.");
assert.ok(!source.includes("Create Client Profile") && !source.includes("beginClientProfile"), "Client Register must not allow direct Client Profile creation.");
assert.ok(source.includes('href="/lead-creation?mode=rep"') && source.includes("+ Create New Lead"), "Client Register must link to the restricted rep Lead Form.");
assert.ok(source.includes('href="/rep-leads?view=calendar"') && source.includes("Calendar View"), "Client Register must link directly to the rep Calendar view.");
assert.ok(source.includes("Search by Client Name, Phone No, Address or Suburb"), "Client register must explain its approved search fields.");
assert.ok(!source.includes('placeholder="Search client, lead or deal"'), "Client search must not be repeated inside an individual profile.");
assert.ok(!source.includes('aria-label="Notifications"'), "Notifications remain deferred until the connected workflow is finalised.");

for (const stage of ["Leads", "Deal", "Sale", "Nurture", "Lost"]) {
  assert.ok(source.includes(`"${stage}"`), `Client register is missing stage ${stage}`);
}

for (const rule of [
  "Product visibility comes from the exact products recorded in the signed sale snapshot",
  "Client Profile and Client Activity are approved and locked as the first-release foundation",
  "Production Client Profile records, permissions and history must use Supabase/server-side persistence",
]) {
  assert.ok(rules.includes(rule), `Missing Client Profile handover rule: ${rule}`);
}

assert.ok(source.includes("signedSaleSnapshot.soldProductGroups"), "Product rows must use the signed product snapshot rather than System Type alone.");
assert.ok(!source.includes("getProductGroupsForSystemType(contractSystemType)"), "System Type alone must not generate product rows.");
assert.ok(source.includes('min={currentSydneyDateInput()}'), "Meeting booking must block dates before the current Sydney date.");
assert.ok(source.includes("Repeated numbers are not accepted."), "NMI repeated-number validation must remain active.");
assert.ok(source.includes("Optional at this stage"), "NMI must remain optional in Client Profile.");
assert.ok(source.includes("Single Line Diagram (SLD)") && source.includes("Voltage Rise Calculation (VRC)"), "Approved document labels are incomplete.");
assert.ok(source.includes("These are upload results, not selections") && source.includes("A label turns green after its matching file is uploaded"), "Document labels must be read-only upload results.");
assert.ok(source.includes("Preferred Name - Document Type - Number") && source.includes(" - Meter 2"), "Document naming instructions are missing.");
assert.ok(source.includes('className="save"') && source.includes("Save &amp; Continue"), "Progressive Save and Save & Continue must both be available.");
assert.ok(source.indexOf('short: "Activity Log"') > source.indexOf('short: "Client Recap"'), "Activity Log must be the final Client Profile tab.");
assert.ok(source.includes('const locked = !canViewSoldSections && ["product", "price", "submission"].includes(section.key)'), "Product, Price and Outcome must stay locked until the deal is won and submitted.");
assert.ok(!source.includes('{ name: "Aarav signed contract.pdf", label: "Signed Contract" }'), "Review data must not fabricate a signed contract that unlocks protected tabs.");
assert.ok(styles.includes(".cp-submission-history>header h3{color:#fff!important}"), "Deal Outcome heading must retain readable contrast.");
assert.ok(source.includes("OFP BALANCE") && source.includes("Final OFP Balance"), "Price reconciliation must retain OFP and final OFP balances.");
assert.ok(source.includes("Captured from the signed contract · read only"), "Payment method and notes must remain signed-contract read-only values.");
assert.ok(source.includes("dealOutcomeStorageKey") && source.includes("Status Last Updated"), "Outcome must retain the current Deal integration boundary and timestamp.");
assert.ok(source.includes("READ ONLY · NEWEST TO OLDEST") && source.includes("Lead Management, Deals, Approvals and Sales Submission create the notes"), "Client Activity Log must be a read-only combined history.");
assert.ok(!source.includes("submitActivityEntry") && !source.includes("ADD ACTIVITY"), "Activity Log must not accept direct manual entries.");

for (const protectedLabel of ["Direct Cost", "Extra Direct Cost", "Full GP", "Rep GP", "Minimum GP", "Commission Eligible Base"]) {
  assert.ok(!source.includes(`label=\"${protectedLabel}\"`), `Management-only value exposed to rep: ${protectedLabel}`);
}

const extraSummary = calculateContractExtraSummary([
  { quantity: 2, unitSaleValue: 100, treatment: "Charged", directCost: 40 },
  { quantity: 1, unitSaleValue: 500, treatment: "Included", directCost: null },
]);
assert.equal(extraSummary.chargedSaleValue, 200);
assert.equal(extraSummary.discountApplied, 500);
assert.equal(extraSummary.directCostTotal, 80);
assert.equal(extraSummary.missingDirectCostCount, 1);
assert.equal(extraSummary.commissionEligibleExtrasValue, 0);

const dealDiscount = calculateDealDiscount({ fullGpPrice: 10000, soldDealPrice: 9000, chargedExtrasValue: 200, extrasNotChargedValue: 500 });
assert.equal(dealDiscount.soldPackagePrice, 8800);
assert.equal(dealDiscount.priceDiscount, 1200);
assert.equal(dealDiscount.totalDiscountApplied, 1700);

console.log("Client Profile register, identity, product-source, access-boundary and price checks passed.");
