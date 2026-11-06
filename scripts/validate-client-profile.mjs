import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { calculateContractExtraSummary, calculateDealDiscount } from "../lib/extra-calculations.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const source = readFileSync(join(root, "app", "client-profile", "page.tsx"), "utf8");
assert.ok(source.includes('label="Preferred Name"') && source.includes('label="Legal Name"'), "Client Profile must keep Preferred Name and verified Legal Name as separate fields.");

const requiredSections = [
  "Client Information",
  "Site Information",
  "Bill Amount",
  "Grid Information",
  "Product Information",
  "Price Information",
  "Document Information",
  "Sale Submission Information",
];

for (const label of requiredSections) {
  if (!source.includes(label)) throw new Error(`Missing client-profile section: ${label}`);
}

const mandatoryDocumentOrder = ["PV Design", "Meter Pic", "Site Legend", "Signed Contract"];
for (let index = 1; index < mandatoryDocumentOrder.length; index += 1) {
  if (source.indexOf(`label: "${mandatoryDocumentOrder[index - 1]}"`) > source.indexOf(`label: "${mandatoryDocumentOrder[index]}"`)) {
    throw new Error("The four mandatory document labels must remain first and in the approved order.");
  }
}
if (source.indexOf('label: "Signed Contract"') > source.indexOf('label: "Electricity Bill"')) {
  throw new Error("Mandatory document labels must appear before optional document labels.");
}

if (source.includes('{ key: "proposal"')) throw new Error("Proposal workspace must remain under Deals, not Client Profile.");
if (source.includes('{ key: "outcome"') || source.includes('{ key: "progress"')) throw new Error("Outcome and Progress belong in Deals, not Client Profile.");

for (const required of [
  "The record locks after Sale Submission.",
  "authorised Admin",
  "REP VIEW",
  "Visit Done",
  "Visit Post Contract",
  "Visit Pre Contract",
  "Scheduled Visit",
  "Request Inspection",
  "Visit not Required",
  "Battery AC Run",
  "Send Request to Admin",
  "Remote Site Visit",
  "Pictures Given",
  "Video Given",
  "Video Call",
  "Google View",
  "Images Taken",
  "Remote Visit Notes",
  "New Connect",
  "Existing Connect",
  "Upgrade Connect",
  "Not Given",
  "Endeavour",
  "Ausgrid",
  "Essential",
  "Retailer Name",
  "Other / Not Listed",
  "431",
  "410",
  "400",
  "420",
  "Automatically selected when the NMI prefix is recognised.",
  "SIGNED CONTRACT SOURCE",
  "YEG-001245 · Version 1",
  "Request Product Change",
  "Changes made to the contract",
  "The signed contract remains the source of truth.",
  "CONTRACT CONTROL FIELD",
  "PV Only",
  "Battery Only",
  "EV Only",
  "PV + Battery",
  "PV + Battery + EV",
  "Battery + EV",
  "Cabinet Only",
  "PV + EV",
  "Cabinet + EV",
  "Cabinet + PV",
  "Cabinet + PV + EV",
  "inverter products recognised",
  "Signed Contract Date",
  "Signed Contract Month",
  "Signed Contract Year",
  "RACKING SYSTEM",
  "No Of Rails",
  "No Of Racking Kits",
  "EV Charger",
  "CABINET",
  "EV CHARGER",
  "Racking Brand Name",
  "Panel Brand",
  "Panel Model No",
  "Battery Brand",
  "Cabinet Brand",
  "Cabinet Model No",
  "EV Charger Brand",
  "EV Charger Model No",
  "Sigenergy",
  "No Of STC Points",
  "OFP Pay Mode",
  "Deposit Checked",
  "OFP Price",
  "Check Lender",
  "Finance Status Check",
  "Cash",
  "Bank",
  "Bank + Cash",
  "Finance",
  "Finance Provider",
  "Plenti",
  "Brighte",
  "Energy Eaze",
  "Creditex",
  "NSW Rebate - Plenti",
  "NSW Rebate - Brighte",
  "Finance Status",
  "Pending",
  "Applied",
  "Not Applied",
  "Rejected",
  "New Vendor",
  "Approved",
  "Application No",
  "Accepted Document Labels",
  "PV Design",
  "Meter Pic",
  "Site Legend",
  "Signed Contract",
  "required ready",
  "correct and accurate",
  "OPEN SOURCE",
  "FINAL REP DECLARATION",
  "Rep Disclaimer",
  "Approved Submission",
  "Management Approval Submission",
  "Send Approved Submission",
  "Send for Management Approval",
  "Submission Approvals",
  "Sales Contract",
  "The secure document will open here",
  "Build Plan",
  "Strata Managed",
  "Required for Strata",
  "Finance approval",
  "CHECK {activeIndex + 1} OF 7",
  "Client Information",
  "Client Name",
  "Phone",
  "Email",
  "Location",
  "Suburb & Postcode",
  "Client Type",
  "Choose the payment arrangement confirmed in the signed contract.",
  "Payment Notes",
  "CONTRACT EXTRAS",
  "Charged / Included",
  "Approved Value",
  "Discount Applied",
  "Included extras are recorded as a deal discount.",
  "Antai",
  "Titan",
  "Mibbet",
  "Inverter Model No",
  "Inverer Phase Type",
  "Model No",
  "Activity Log",
  "ADD ACTIVITY ENTRY",
  "What Happened",
  "Next Follow-Up",
  "Submit Entry",
  "Face to Face",
  "the rep cannot edit or delete it",
  "NEWEST TO OLDEST",
]) {
  if (!source.includes(required)) throw new Error(`Missing protected workflow text: ${required}`);
}

for (const protectedLabel of ["Direct Cost", "Extra Direct Cost", "Full GP", "Rep GP", "Minimum GP", "Commission Eligible Base"]) {
  if (source.includes(`label=\"${protectedLabel}\"`)) throw new Error(`Management-only price exposed: ${protectedLabel}`);
}

if (!source.includes("profileReviewChecksComplete && mandatoryDocumentsComplete && financeApprovalComplete") || !source.includes("reviewCompleteForApproval && repDeclaration")) {
  throw new Error("Approved Submission must require all profile checks, mandatory documents, finance approval when applicable and the rep declaration.");
}
if (!source.includes("if (!approvedSubmissionReady || dealSubmitted) return")) {
  throw new Error("Incomplete or duplicate submissions must be blocked.");
}
if (!source.includes('className="cp-flow"') || !source.includes('className="cp-profile-attachments"') || !source.includes('className="cp-profile-document-viewer"')) {
  throw new Error("Review must use top section tabs, left attachments/checklists and a same-screen document preview.");
}
if (!source.includes("function requestManualApproval()") || !source.includes("managementApprovalItems")) {
  throw new Error("Incomplete submissions must route to a tracked Management Approval Submission.");
}
if (source.indexOf('className="cp-final-disclaimer"') > source.indexOf('className="cp-submission-choice-tabs"')) {
  throw new Error("The Rep Disclaimer must appear before both submission choices.");
}
if (!source.includes('...(strataManaged ? ["Strata Approval" as DocumentType] : [])')) {
  throw new Error("Strata Approval must become conditionally required when Strata Managed is selected.");
}
if (!source.includes("const profileChecklists: Record<SectionKey") || !source.includes("activeProfileChecklist.items.map")) {
  throw new Error("Every active top-level section must provide its own field-by-field checklist.");
}
if (!source.includes('label: "System Type"') || source.indexOf('label: "System Type"') > source.indexOf('label: "Panels"')) {
  throw new Error("Product review must show System Type before conditional product groups.");
}
for (const commercialClientField of ["Company Name", "Business Name", "Industry", "Position", "ABN"]) {
  if (!source.includes(`label: "${commercialClientField}"`)) throw new Error(`Commercial Client review is missing ${commercialClientField}.`);
}
if (!source.includes("setProfileSourceOpen(true)") || !source.includes('className="cp-profile-document-viewer"')) {
  throw new Error("Selecting a source attachment must open it in the main right-hand viewer.");
}
if (!source.includes("setProfileSourceOpen(false)") || !source.includes("Back to {sections[activeIndex].short}")) {
  throw new Error("The rep must be able to return from a source preview to the active profile section.");
}
if (!source.includes("const isSectionComplete") || source.includes("index < activeIndex ? \"complete\"")) {
  throw new Error("Top-step completion must reflect completed checks, not navigation position.");
}
if (!source.includes("const submissionMessages = [") || (source.match(/message: "/g) ?? []).length !== 10) {
  throw new Error("Submission completion must rotate across exactly ten approved morale messages.");
}
if (!source.includes("Math.floor(Math.random() * submissionMessages.length)") || !source.includes('setSubmissionPath("approved")') || !source.includes('setSubmissionPath("management")')) {
  throw new Error("Both submission paths must open an honest randomly selected success message.");
}
if (!source.includes('className={`cp-submission-success ${submissionPath}`}') || !source.includes("Return to My Leads")) {
  throw new Error("Completed submissions must show the dedicated rep success screen and a clear next action.");
}
if (!source.includes("A NOTE FROM VICK") || !source.includes("Projects will love you for this clean submission.")) {
  throw new Error("The success screen must retain Vick's personal morale note for the rep.");
}
if (!source.includes("function submitActivityEntry()") || !source.includes("setRepActivityEntries((current) => [entry, ...current])")) {
  throw new Error("Client Profile activity entries must append immutably in newest-first order.");
}
if (source.includes('className="cp-identifiers"') || source.includes("Client journey identifiers")) {
  throw new Error("Client/deal identifier boxes belong in the main records view, not the compact Client Profile hero.");
}
if (!source.includes("Book a Meeting") || !source.includes("blockedClientMeetingSlots") || !source.includes("confirmClientMeeting")) {
  throw new Error("Client Profile must offer collision-aware meeting booking inside and outside Activity Log.");
}
if (!source.includes('"08:00"') || !source.includes('"19:00"')) {
  throw new Error("Client meeting availability must run from 8:00 AM through 7:00 PM.");
}
if (!source.includes("Information Captured So Far") || !source.includes("clientChecklist.filter")) {
  throw new Error("Activity Log must show a live Know Your Client summary using populated profile data.");
}
if (!source.includes("!activityOpen && !bookingOpen && <label>")) {
  throw new Error("The general client search must be hidden in the dedicated Activity Log and meeting booking views.");
}
if (source.includes("deleteActivityEntry") || source.includes("editActivityEntry")) {
  throw new Error("Rep-submitted activity entries must not expose edit or delete controls.");
}

const extraSummary = calculateContractExtraSummary([
  { quantity: 2, unitSaleValue: 100, treatment: "Charged", directCost: 40 },
  { quantity: 1, unitSaleValue: 500, treatment: "Included", directCost: null },
]);
if (extraSummary.chargedSaleValue !== 200) throw new Error("Charged extras must add their approved selling value.");
if (extraSummary.discountApplied !== 500) throw new Error("Included extras must record their approved value as Discount Applied.");
if (extraSummary.directCostTotal !== 80 || extraSummary.missingDirectCostCount !== 1) throw new Error("Extra direct cost provenance must remain distinct and complete.");
if (extraSummary.commissionEligibleExtrasValue !== 0) throw new Error("Extras must remain outside the rep commission base.");

const dealDiscount = calculateDealDiscount({ fullGpPrice: 10000, soldDealPrice: 9000, chargedExtrasValue: 200, extrasNotChargedValue: 500 });
if (dealDiscount.soldPackagePrice !== 8800) throw new Error("Charged extras must be removed before calculating the package price discount.");
if (dealDiscount.priceDiscount !== 1200 || dealDiscount.totalDiscountApplied !== 1700) throw new Error("Discount Applied must combine protected-price discount and Extras Not Charged.");
const pendingDiscount = calculateDealDiscount({ fullGpPrice: null, soldDealPrice: 9000, chargedExtrasValue: 200, extrasNotChargedValue: 500 });
if (pendingDiscount.priceDiscount !== null || pendingDiscount.totalDiscountApplied !== null) throw new Error("Missing Full GP source must block the final Discount Applied value.");

console.log("Client Profile structure, access boundary and submission lock checks passed.");
