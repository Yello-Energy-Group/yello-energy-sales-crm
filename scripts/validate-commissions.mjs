import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { calculateCommission, calculateCommissionSalePrice, calculateSubmittedCommissionEstimate, commissionPlans, evaluateCommsMonthClose } from "../lib/commissions.mjs";
import { addCalendarMonths, getSydneyMonthCycle } from "../lib/month-cycle.mjs";

assert.equal(commissionPlans.australian.baseRate, 0.04, "Australian standard rate must be 4%");
assert.equal(commissionPlans.australian.targetRate, 0.05, "Australian target rate must be 5%");
assert.equal(commissionPlans.overseas.baseRate, 0.012, "Overseas contractor standard rate must be 1.2%");
assert.equal(commissionPlans.overseas.targetRate, 0.02, "Overseas target rate must be 2%");
assert.equal(commissionPlans.phillip.baseRate, 0.08, "Phillip standard rate must be 8%");
assert.equal(commissionPlans.phillip.targetRate, 0.08, "Phillip target rate must remain 8%");
assert.equal(commissionPlans.nonSales.baseRate, 0.05, "Non Sales-Rep commission must be 5%");
assert.equal(commissionPlans.nonSales.targetRate, 0.05, "Non Sales-Rep commission must remain flat at 5%");

const protectedPrice = calculateCommissionSalePrice({ signedSaleTotal: 17_000, approvedSalePrice: 20_000, repGpPrice: 18_000, chargedAddOns: 0, freeAddOns: 0, evValue: 0 });
assert.equal(protectedPrice.effectiveDealValue, 17_000, "Effective deal value must preserve the actual system sale value");
assert.equal(protectedPrice.gpShortfall, 1_000, "The shortfall below Rep GP Price must be measured dollar-for-dollar");
assert.equal(protectedPrice.commissionSalePrice, 19_000, "The GP shortfall must reduce Approved Sale Price to the Commission Sale Price");

const noShortfall = calculateCommissionSalePrice({ signedSaleTotal: 22_000, approvedSalePrice: 20_000, repGpPrice: 18_000, chargedAddOns: 1_000, freeAddOns: 500, evValue: 1_500 });
assert.equal(noShortfall.actualSystemSalePrice, 19_500, "Charged add-ons and EV value must be excluded from actual system sale price");
assert.equal(noShortfall.effectiveDealValue, 19_000, "Included add-ons must reduce effective deal value");
assert.equal(noShortfall.gpShortfall, 0, "Deals at or above Rep GP Price must not create a shortfall");
assert.equal(noShortfall.commissionSalePrice, 20_000, "Approved Sale Price must remain unchanged when protected GP is met");

const rawDeal = {
  saleId: "YEG-TEST", dealId: "DEAL-TEST", clientName: "Test Client", repName: "Jack", systemType: "PV + Battery", plan: "australian", submittedDate: "2026-10-19",
  soldPrice: protectedPrice.commissionSalePrice, nonCommissionableValue: 0, targetMet: true, nextPayrun: "December 2026", status: "Estimated", commissionApprovalStatus: "Raw",
};
const originalEstimate = calculateSubmittedCommissionEstimate({ plan: "australian", submittedCommissionBase: 20_000, targetMet: false });
assert.equal(originalEstimate.originalEstimatedCommission, 800, "Original Estimated Comms must be captured from the submitted sale at the standard rate");
const locked = calculateCommission(rawDeal);
assert.equal(locked.estimatedCommission, null, "Raw Comms must not calculate an estimate before management approval");

const approved = calculateCommission({ ...rawDeal, commissionApprovalStatus: "Approved" });
assert.equal(approved.commissionableValue, 19_000, "Commission Sale Price must become the commission base after approval");
assert.equal(approved.appliedRate, 0.05, "Target rate must apply when target is met");
assert.equal(approved.estimatedCommission, 950, "Estimated commission must use the protected Commission Sale Price");
assert.equal(approved.payableCommission, null, "An estimate must not become payable before finalisation");

const finalised = calculateCommission({ ...rawDeal, commissionApprovalStatus: "Approved", status: "Finalised" });
assert.equal(finalised.payableCommission, 950, "Only a finalised deal may expose a payable commission amount");
assert.throws(() => calculateCommissionSalePrice({ signedSaleTotal: 1_000, approvedSalePrice: 1_000, repGpPrice: 900, chargedAddOns: 800, freeAddOns: 0, evValue: 300 }), /cannot exceed/, "Invalid excluded values must fail safely");

const blockedMonth = evaluateCommsMonthClose({ approvalStatuses: ["Approved", "Review", "Held", "Cancelled"], managementBalanced: true });
assert.equal(blockedMonth.canMarkAccurate, false, "Review or Held sales must block Accurate Comms for the month");
assert.equal(blockedMonth.unresolvedCount, 2, "Every unresolved Comms Approval sale must be counted");
const unbalancedMonth = evaluateCommsMonthClose({ approvalStatuses: ["Approved", "Cancelled"], managementBalanced: false });
assert.equal(unbalancedMonth.canMarkAccurate, false, "A month must not become Accurate before management confirms it is balanced");
const accurateMonth = evaluateCommsMonthClose({ approvalStatuses: ["Approved", "Approved", "Cancelled"], managementBalanced: true });
assert.equal(accurateMonth.canMarkAccurate, true, "Only a balanced month containing approved sales and no unresolved sales may become Accurate");
const januaryCycle = getSydneyMonthCycle(new Date("2027-01-15T00:00:00Z"));
assert.deepEqual(januaryCycle, { month: "2027-01", start: "2027-01-01", end: "2027-01-31" }, "Comms views must derive the active Sydney calendar month automatically");
assert.equal(addCalendarMonths("2026-12", 2), "2027-02", "The Comms pay cycle must roll safely across calendar years");

const page = readFileSync(new URL("../app/commissions/page.tsx", import.meta.url), "utf8");
for (const text of ["Comms Approval", "Comms Criteria", "Submitted Sales Awaiting Comms Approval", "Original Estimated Comms", "Management-Approved Comms", "Comms Difference", "Estimated · Locked", "Rep GP Price", "GP Difference", "Final Approved Price", "Open Sale Contract", "Comms Approved", "Pay Period", "Accurate Comms", "Comms Made by Rep", "Comms Month", "Total OFP", "Approved OFP", "Non Sales-Rep Comms", "No minimum sales commitment or target", "Nathan", "Vick"]) assert.ok(page.toLowerCase().includes(text.toLowerCase()), `Comms page is missing: ${text}`);
assert.ok(!page.includes("Commission Review"), "The redundant Comms Review tab must not be present");
assert.ok(!page.includes("Performance Check"), "Comms reports must not have a separate Performance Check tab");
assert.ok(page.includes('sale.status === "Approved"'), "Only management-approved sales may enter Comms Approved");
assert.ok(page.includes("Only Approved sales enter Comms Approved"), "The manual approval gate must be explicit in the management interface");
assert.ok(!page.includes("sale.submittedDate.slice(0, 7)"), "Comms Approved must not display technical YYYY-MM dates");
assert.ok(!page.includes("APPROVED COMMISSION FOLLOW-THROUGH"), "Comms Approval must not display finalised commission reporting");
assert.ok(page.includes('active="commissions"'), "Company Commission page must activate its sidebar tab");
const repPage = readFileSync(new URL("../app/rep-commissions/rep-commissions-panel.tsx", import.meta.url), "utf8");
for (const text of ["My Comms", "My Rules", "Original Estimated Comms", "Accurate Comms", "Pending Comms", "Paid Comms", "This Month Pay Period", "exact payroll date to be confirmed", "Only the rules assigned", "currentCycle.month"]) assert.ok(repPage.toLowerCase().includes(text.toLowerCase()), `Rep Comms page is missing: ${text}`);
assert.ok(!repPage.includes("Rep GP Price"), "Rep Comms must not expose Rep GP Price");
assert.ok(!repPage.includes("Comms Difference"), "Rep Comms must not expose management variance calculations");

console.log("Commission plans, approval gate and protected GP shortfall formula validated.");
