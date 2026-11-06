import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const source = readFileSync(join(root, "app", "approvals", "page.tsx"), "utf8");

for (const required of [
  "Finance Applications",
  "Price Approvals",
  "LOWER PRICE REQUEST",
  "REP-APPROVED PRICE",
  "CUSTOMER REQUESTED PRICE",
  "GP PROTECTION REVIEW",
  "DECISION NOTE",
  "Approve Requested Price",
  "Finance Provider",
  "Application No",
  "Application Date",
  "Approval Date",
  "Assigned Rep",
  "Pending",
  "Applied",
  "Approved",
  "Rejected",
  "Only Finance Status is editable while this application remains open.",
  "REP TASK REQUIRED",
  "Future automation",
  "Submission Approvals",
  "APPROVAL SUBMISSION",
  "MISSING SALES DOCUMENTS",
  "UNCHECKED SUBMISSION ITEMS",
  "APPROVAL DOES NOT CLOSE THE MISSING ITEMS",
  "Approve Sale With Outstanding Items",
  "Returned to Rep",
]) {
  if (!source.includes(required)) throw new Error(`Missing Finance Approval control: ${required}`);
}

if (!source.includes('const isFinanceOpen = financeStatus === "Pending" || financeStatus === "Applied"')) {
  throw new Error("Finance Status must be editable only while Pending or Applied.");
}
if (!source.includes('nextStatus === "Approved" ? new Intl.DateTimeFormat("en-AU"')) {
  throw new Error("Approved Finance applications must stamp an approval date.");
}
if (!source.includes('priceApprovalStatus !== "Pending Management Review" || !priceDecisionNote.trim()')) {
  throw new Error("Price decisions must remain locked until management records a decision note.");
}
if (!source.includes('decidePrice("Approved")') || !source.includes('decidePrice("Returned to Rep")')) {
  throw new Error("Price Approval must support an explicit approve or return decision.");
}
if (!source.includes('setSubmissionApprovalStatus("Approved · Outstanding Items")')) {
  throw new Error("Management must be able to approve an incomplete submission without closing its outstanding items.");
}

console.log("Finance Approval status, lock and task-state checks passed.");
