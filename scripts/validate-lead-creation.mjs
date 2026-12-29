import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { getLeadSourceType, leadRelationships, resolveLeadPrerequisites, SELF_GENERATED_LEAD_SOURCE, selfGeneratedLeadTypes } from "../lib/leads/lead-management.ts";

const source = readFileSync(new URL("../app/lead-creation/page.tsx", import.meta.url), "utf8");
const referenceSource = readFileSync(new URL("../lib/leads/lead-reference.ts", import.meta.url), "utf8");
const leadFields = readFileSync(new URL("../lib/leads/lead-management.ts", import.meta.url), "utf8");

const requiredFields = ["LEAD_TYPE_LABEL", "Project Type", "System Type", "Appointment Type", "Lead Notes", "Client Name", "Contact 1", "Lead Source"];
const optionalFields = ["Appointment Date", "Location", "Suburb", "Postcode", "Contact 2", "Email 1", "Email 2", "Company Name", "Business Name", "Position", "ABN", "Bill Amount", "Preferred Contact Method"];
const leadDetails = source.slice(source.indexOf('aria-labelledby="lead-details-heading"'), source.indexOf('aria-labelledby="client-details-heading"'));
const leadOrder = ['label="Lead Source"', "label={LEAD_TYPE_LABEL}", "label={CLIENT_TYPE_LABEL}", 'label="Appointment Type"', "Appointment Date", "Bill Amount"];
assert.ok(leadOrder.every((field, index) => leadDetails.includes(field) && (index === 0 || leadDetails.indexOf(leadOrder[index - 1]) < leadDetails.indexOf(field))), "Lead Details must keep the six approved fields together and in order");
const workbookOptions = [
  "New Site", "Existing PV", "ADD PV", "New Construction", "Not Given",
  "Phone Consultation", "Site Consultation", "Both Phone + Visit", "Internet - Solar Choice", "Internet - Energy Smart",
  "Yello - Internal", "Yello - Referral", "Advert - Newspaper",
  "Advert - SEO", "Advert - Meta Ad", "Call Centre - 1", "Call Centre - 2",
];

for (const field of [...requiredFields, ...optionalFields]) {
  assert.ok(source.includes(field), `Missing canonical field: ${field}`);
}
for (const option of workbookOptions) {
  assert.ok(source.includes(`\"${option}\"`), `Missing approved option: ${option}`);
}
assert.doesNotMatch(source, /Activity Log|styles.sideColumn/, "Lead Form must stay focused on lead entry");
assert.equal(SELF_GENERATED_LEAD_SOURCE, "Yello - Self Generated");
assert.match(source, /const repLeadSources = \[SELF_GENERATED_LEAD_SOURCE\];/);
assert.deepEqual(selfGeneratedLeadTypes, ["Upgrade", "Referral", "Repeat"]);
assert.deepEqual(leadRelationships, ["Upgrade", "Referral", "Repeat", "New Client"]);
const validLead = { systemType: "PV Only", siteType: "Residential", leadSource: SELF_GENERATED_LEAD_SOURCE };
for (const leadRelationship of selfGeneratedLeadTypes) {
  assert.equal(getLeadSourceType(SELF_GENERATED_LEAD_SOURCE, leadRelationship), leadRelationship);
  assert.deepEqual(resolveLeadPrerequisites({ ...validLead, leadRelationship }), {
    systemType: "PV Only", siteType: "Residential", leadRelationship,
  });
}
for (const leadRelationship of [undefined, "", "Not Given", "New Client"]) {
  assert.equal(getLeadSourceType(SELF_GENERATED_LEAD_SOURCE, leadRelationship), null);
  assert.equal(resolveLeadPrerequisites({ ...validLead, leadRelationship }), undefined);
}
for (const leadSource of ["Yello - Referral", "Internet - Solar Choice", "Yello - Internal"]) {
  assert.equal(getLeadSourceType(leadSource), "New Client");
  assert.equal(getLeadSourceType(leadSource, "Referral"), "New Client");
  assert.equal(resolveLeadPrerequisites({ ...validLead, leadSource, leadRelationship: "Repeat" })?.leadRelationship, "New Client");
}
assert.equal(getLeadSourceType("Self-generated", "Repeat"), "Repeat");
assert.equal(getLeadSourceType("", "Repeat"), null);
assert.match(source, /resolveLeadPrerequisites\(form\)/, "Lead Form must validate all three prerequisites");
assert.match(source, /\.\.\.prerequisites,/, "Lead Form must save the validated prerequisites");
for (const field of Object.keys(validLead)) {
  assert.equal(resolveLeadPrerequisites({ ...validLead, leadRelationship: "Upgrade", [field]: "" }), undefined);
  assert.equal(resolveLeadPrerequisites({ ...validLead, leadRelationship: "Upgrade", [field]: "Not Given" }), undefined);
}
assert.match(source, /options={contractSystemTypes}/, "Lead Form must reuse the CRM System Type choices");
assert.ok(source.indexOf('label="Lead Source"') < source.indexOf("Client Name<b"), "Lead Source belongs above the contact fields");
assert.ok(source.includes("billAmount: form.billAmount ? Number(form.billAmount)"), "The entered bill amount must be saved as a number");
assert.match(source, /preferredContactMethod: preferredContactMethods.find/, "The selected contact method must be saved");
assert.ok(source.includes("label={CLIENT_TYPE_LABEL}") && source.includes("options={clientTypes}"), "The Lead Form must reuse the shared Client Type field and options.");
assert.ok(leadFields.includes('CLIENT_TYPE_LABEL = "Client Type"') && leadFields.includes('clientTypes = ["Residential", "Commercial"]'), "The shared Client Type must use the approved label and choices.");
assert.ok(source.includes("Saving to the live CRM will be connected after approval."), "Review build must not claim live persistence");
assert.ok(source.indexOf("Client Name<b") < source.indexOf("<LocationField"), "Client Name must remain above Location");
assert.ok(source.includes('form.siteType === "Commercial"'), "Commercial details must open from Client Type");
assert.ok(!source.includes("Copy Form Link"), "Form links belong on dashboard shortcuts, not inside Lead Creation");
assert.doesNotMatch(source, />Industry[ <]/, "Industry should be removed from the Lead Form");
for (const heading of ["Client Details", "Business Details", "Site Details", "Documents"]) {
  assert.ok(source.includes(">" + heading + "</h2>"), "Missing Lead Form section: " + heading);
}
assert.ok(source.includes("Upload Files"), "Residential and Commercial contact forms must include file upload");
assert.ok(source.includes("multiple"), "The upload field must accept multiple files");
assert.ok(source.includes('normalized.includes(firstName)'), "Files must contain the client first name");
assert.ok(source.includes('normalized.includes("bill") || normalized.includes("meter")'), "Files must be restricted to bill or meter naming");
assert.ok(source.includes('createdLeadId || "Assigned on creation"'), "Lead ID should identify a record only after creation");
assert.ok(source.includes("Lead ID"), "The automatic lead reference must appear beside the form actions");
assert.ok(source.includes("the number stays fixed while PL changes to NL, AL, DEAL or DC"), "The UI must explain the approved journey-reference rule");
for (const stage of ["PL", "NL", "AL", "DEAL", "DC"]) {
  assert.ok(referenceSource.includes(` ${stage}:`), `Missing lead journey stage: ${stage}`);
}
assert.ok(referenceSource.includes('padStart(6, "0")'), "Lead sequence must use one consistent six-digit display");

console.log("Lead Creation field contract validated.");
