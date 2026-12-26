import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../app/approvals/page.tsx", import.meta.url), "utf8");

for (const tab of ["Price Approvals", "Product Changes", "Finance Applications", "Submission Approvals"]) {
  assert.ok(source.includes(tab), "Missing approval tab: " + tab);
}
assert.match(source, /readSavedProfiles<SubmissionProfile>/);
assert.match(source, /submission\?\.path === "management"/);
assert.match(source, /review\.step !== 2/);
assert.match(source, /recordClientProfile\(\{ \.\.\.profile, submissionDecision: decision \}, profile/);
assert.match(source, /Outstanding items remain open/);
assert.doesNotMatch(source, /APR-PRICE-1048|Aarav Sharma/);
console.log("Recorded approval queue and two-step submission decision checks passed.");
