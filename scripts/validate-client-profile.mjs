import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { calculateContractExtraSummary, calculateDealDiscount } from "../lib/extra-calculations.mjs";
import { locateReturnedClient } from "../lib/client-register-return.ts";
import { buildClientRegister, clientPipelineStatuses } from "../lib/client-register.ts";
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

assert.ok(source.includes('["Client Name", "Client ID", "Client Stage", "Status", "Rep Name", "System Type", CLIENT_TYPE_LABEL, showingSales ? "Submission Status" : "Next Action", "Creation Log", "Last Update"]'), "Client register columns must follow the approved order.");
assert.match(source, /crm-record-name" onClick={openClient}/, "The client name must open the record");
assert.doesNotMatch(source, /className="cp-open-client"/, "Duplicate record-opening buttons must stay out of the register");

assert.ok(source.includes("buildClientRegister"), "Use the connected register projection.");
assert.ok(source.includes("Legal Name from the source document"), "Sales Submission must identify the client by verified Legal Name.");
assert.ok(source.includes("clientProfileStorageKey") && source.includes("saveCurrentProfile"), "Profile data must persist for the linked workspaces.");
assert.ok(source.includes("registerQuery") && source.includes("filteredRegisterProfiles"), "Client register search must filter profiles.");
assert.ok(!source.includes("Create Client Profile") && !source.includes("beginClientProfile"), "Client Register must not allow direct Client Profile creation.");
assert.ok(!source.includes("+ Create New Lead"), "The Client Register banner should leave lead creation to the sidebar.");
assert.ok(!source.includes("Calendar View"), "The Client Register banner should leave the Calendar to its workspace.");
assert.ok(source.includes("Search by Client Name, Phone No, Address or Suburb"), "Client register must explain its approved search fields.");
assert.ok(!source.includes('placeholder="Search client, lead or deal"'), "Client search must not be repeated inside an individual profile.");
assert.ok(!source.includes('aria-label="Notifications"'), "Notifications remain deferred until the connected workflow is finalised.");

const testLead = (id, leadStatus, leadOwner = "Jack") => ({ id, leadStatus, leadOwner,
  clientName: "Client " + id, siteType: "Residential", leadCreationDate: "2026-12-18T00:00:00Z" });
const testDeal = (leadId, stage, rep = "Jack", createdAt = "2026-12-19T00:00:00Z") => ({
  id: "DEAL-" + leadId, leadId, stage, rep, createdAt,
});
const leads = [
  testLead("PL-300", "New Lead"), testLead("PL-301", "Working On It"), testLead("PL-302", "Nurture"),
  testLead("PL-303", "Rejected"), testLead("PL-304", "Qualified"), testLead("PL-305", "Qualified"),
  testLead("PL-306", "Qualified"), testLead("PL-307", "Qualified"), testLead("PL-308", "Qualified"),
  testLead("PL-309", "Qualified"), testLead("PL-310", "New Lead", "Unassigned"),
];
const deals = [
  testDeal("PL-304", "Project Assessment"), testDeal("PL-305", "Proposal Sent"),
  testDeal("PL-306", "No Response"), testDeal("PL-307", "Sale Lost"),
  testDeal("PL-308", "Sale Won"), testDeal("PL-309", "New Deal", "Jay"),
];
const profiles = [{
  clientId: "CID-LEGACY", leadId: "PL-304", preferredName: "Preferred name",
  address: "Saved address", stage: "Lost", creationDate: "2026-12-19T00:00:00Z",
}];
const register = buildClientRegister({ leads, deals, profiles, account: "Jack" });
assert.deepEqual(new Set(register.rows.map(row => row.status)), new Set(clientPipelineStatuses), "A client's status must reflect its current lead or deal");
assert.equal(register.rows.find(row => row.leadId === "PL-300").href, "/rep-leads?leadId=PL-300&rep=Jack", "A new lead appears immediately and opens Lead Management");
const connectedDeal = register.rows.find(row => row.leadId === "PL-304");
assert.equal(connectedDeal.preferredName, "Preferred name", "A saved Preferred Name survives progression");
assert.equal(connectedDeal.clientId, "CID-LEGACY", "A saved Client ID survives progression");
assert.equal(connectedDeal.href, "/deals?dealId=DEAL-PL-304&rep=Jack");
assert.equal(register.rows.find(row => row.leadId === "PL-300").clientStage, "Prospect");
assert.equal(connectedDeal.clientStage, "Deal");
assert.equal(register.sales[0].clientStage, "Sale");
assert.equal(register.sales.length, 1, "A win goes to Sale Submission even before a profile is saved");
assert.equal(register.sales[0].href, "/sales-submission?dealId=DEAL-PL-308&leadId=PL-308&rep=Jack");
const returnedDeal = { leadId: "PL-308", clientStage: "Deal", stageTab: "Deal", saleView: "Won" };
const returnAfterWin = locateReturnedClient(returnedDeal, register);
assert.equal(returnAfterWin.stageTab, "Sale", "A newly won deal returns under Sale Won");
assert.equal(returnAfterWin.saleView, "Won");
assert.equal(returnAfterWin.profile.leadId, returnedDeal.leadId);
const returnFromLostCard = locateReturnedClient({ ...returnedDeal, leadId: "PL-307", stageTab: "Sale", saleView: "Pipeline" }, register);
assert.equal(returnFromLostCard.stageTab, "Sale", "A deal opened from the Sale board returns to that board");
assert.equal(returnFromLostCard.saleView, "Lost", "A newly lost deal shows under the lost KPI");
assert.equal(buildClientRegister({ leads, deals, profiles, account: "Jay" }).rows[0].leadId, "PL-309", "Use the current deal owner after a transfer");
assert.equal(buildClientRegister({ leads, deals, profiles, account: "Jack", management: true }).rows.length, 10, "Management can see non-won clients, including unassigned leads");

for (const rule of [
  "Product visibility comes from the exact products recorded in the signed sale snapshot",
  "Client Profile and Client Activity are approved and locked as the first-release foundation",
  "Production Client Profile records, permissions and history must use Supabase/server-side persistence",
]) {
  assert.ok(rules.includes(rule), `Missing Client Profile handover rule: ${rule}`);
}

assert.ok(source.includes("signedSaleReview?.productFields"), "Product rows must use the signed product snapshot rather than System Type alone.");
assert.ok(!source.includes("getProductGroupsForSystemType(contractSystemType)"), "System Type alone must not generate product rows.");
assert.ok(source.includes('min={currentSydneyDateInput()}'), "Meeting booking must block dates before the current Sydney date.");
assert.ok(source.includes("Repeated numbers are not accepted."), "NMI repeated-number validation must remain active.");
assert.ok(source.includes("NMI has not yet been issued") && source.includes("missingGridFields("), "Enforce the approved new connection NMI exception.");
assert.ok(source.includes("Complete Client Profile first") && source.includes("Save and return to order"), "Submission must direct reps to Client Profile.");
assert.ok(source.includes("...selectedProfile, wonAt:") && !source.includes("...currentProfileSummary, wonAt:"), "Submit the reviewed saved profile without overwriting it with form defaults.");
assert.ok(!source.includes('title === "Outcome" ? <label'), "Project notes belong in Client Profile.");
const documentTypes = readFileSync(join(root,"lib","order-document-types.ts"),"utf8");
assert.ok(documentTypes.includes("Single Line Diagram (SLD)") && documentTypes.includes("Voltage Rise Calculation (VRC)"), "Approved document labels are incomplete.");
assert.ok(source.includes("These are upload results, not selections") && source.includes("A label turns green after its matching file is uploaded"), "Document labels must be read-only upload results.");
assert.ok(source.includes("Preferred Name - Document Type - Number"), "Document naming instructions are missing.");
assert.ok(source.includes('className="save"') && source.includes("Save &amp; Continue"), "Progressive Save and Save & Continue must both be available.");
assert.ok(source.indexOf('short: "Activity Log"') > source.indexOf('short: "Client Recap"'), "Activity Log must be the final Client Profile tab.");
assert.ok(source.includes('const locked = !canViewSoldSections && ["product", "price", "submission"].includes(section.key)'), "Product, Price and Outcome must stay locked until the deal is won and submitted.");
assert.ok(!source.includes('{ name: "Aarav signed contract.pdf", label: "Signed Contract" }'), "Review data must not fabricate a signed contract that unlocks protected tabs.");
assert.ok(styles.includes(".cp-submission-history>header h3{color:#fff!important}"), "Deal Outcome heading must retain readable contrast.");
assert.ok(source.includes("signedSaleReview?.priceFields") && source.includes("hasVerifiedSaleReview && contractSigned"), "Price reconciliation must retain OFP and final OFP balances.");
assert.ok(source.includes("Awaiting verified details from the signed sale."), "Payment method and notes must remain signed-contract read-only values.");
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
