export const commissionPlans = {
  australian: {
    id: "australian",
    label: "Salary Comms",
    baseRate: 0.04,
    targetRate: 0.05,
  },
  overseas: {
    id: "overseas",
    label: "Overseas Contractors",
    baseRate: 0.012,
    targetRate: 0.02,
  },
  phillip: {
    id: "phillip",
    label: "Contractor No Base",
    baseRate: 0.08,
    targetRate: 0.08,
  },
  nonSales: {
    id: "nonSales",
    label: "Non Sales-Rep Comms",
    baseRate: 0.05,
    targetRate: 0.05,
  },
};

function requireMoney(value, label) {
  if (!Number.isFinite(value) || value < 0) {
    throw new RangeError(`${label} must be a valid non-negative amount.`);
  }
}

export function calculateCommissionSalePrice(input) {
  requireMoney(input.signedSaleTotal, "Signed sale total");
  requireMoney(input.approvedSalePrice, "Approved sale price");
  requireMoney(input.repGpPrice, "Rep GP price");
  requireMoney(input.chargedAddOns, "Charged add-ons");
  requireMoney(input.freeAddOns, "Included add-ons");
  requireMoney(input.evValue, "EV value");

  const excludedChargedValue = input.chargedAddOns + input.evValue;
  if (excludedChargedValue > input.signedSaleTotal) {
    throw new RangeError("Charged add-ons and EV value cannot exceed the signed sale total.");
  }

  const actualSystemSalePrice = input.signedSaleTotal - excludedChargedValue;
  if (input.freeAddOns > actualSystemSalePrice) {
    throw new RangeError("Included add-ons cannot exceed the actual system sale price.");
  }

  const effectiveDealValue = actualSystemSalePrice - input.freeAddOns;
  const gpShortfall = Math.max(input.repGpPrice - effectiveDealValue, 0);
  const commissionSalePrice = Math.max(input.approvedSalePrice - gpShortfall, 0);

  return {
    actualSystemSalePrice,
    effectiveDealValue,
    gpShortfall,
    commissionSalePrice,
  };
}

export function calculateCommission(deal) {
  const plan = commissionPlans[deal.plan];
  if (!plan) throw new RangeError("A controlled commission plan is required.");
  if (!Number.isFinite(deal.soldPrice) || deal.soldPrice < 0) throw new RangeError("Sold price must be a valid non-negative amount.");
  if (!Number.isFinite(deal.nonCommissionableValue) || deal.nonCommissionableValue < 0) throw new RangeError("Non-commissionable value must be a valid non-negative amount.");
  if (deal.nonCommissionableValue > deal.soldPrice) throw new RangeError("Non-commissionable value cannot exceed the sold price.");

  if (deal.commissionApprovalStatus !== "Approved") {
    return {
      ...deal,
      commissionableValue: null,
      appliedRate: null,
      estimatedCommission: null,
      payableCommission: null,
    };
  }

  const commissionableValue = deal.soldPrice - deal.nonCommissionableValue;
  const appliedRate = deal.targetMet ? plan.targetRate : plan.baseRate;
  const estimatedCommission = commissionableValue * appliedRate;
  const payableCommission = deal.status === "Finalised" ? estimatedCommission : null;

  return {
    ...deal,
    commissionableValue,
    appliedRate,
    estimatedCommission,
    payableCommission,
  };
}

export function calculateSubmittedCommissionEstimate(input) {
  const plan = commissionPlans[input.plan];
  if (!plan) throw new RangeError("A controlled commission plan is required.");
  requireMoney(input.submittedCommissionBase, "Submitted commission base");

  const appliedRate = input.targetMet ? plan.targetRate : plan.baseRate;
  return {
    submittedCommissionBase: input.submittedCommissionBase,
    appliedRate,
    originalEstimatedCommission: input.submittedCommissionBase * appliedRate,
  };
}

export function evaluateCommsMonthClose(input) {
  if (!Array.isArray(input.approvalStatuses)) {
    throw new TypeError("Comms approval statuses are required.");
  }

  const unresolvedCount = input.approvalStatuses.filter((status) => status === "Review" || status === "Held").length;
  const approvedCount = input.approvalStatuses.filter((status) => status === "Approved").length;
  const invalidStatuses = input.approvalStatuses.filter((status) => !["Review", "Approved", "Held", "Cancelled"].includes(status));

  if (invalidStatuses.length) {
    throw new RangeError("An unsupported Comms Approval status was supplied.");
  }

  const blockers = [];
  if (unresolvedCount) blockers.push(`${unresolvedCount} sale${unresolvedCount === 1 ? "" : "s"} remain in Review or Held`);
  if (!input.managementBalanced) blockers.push("Management has not confirmed the month is balanced");
  if (!approvedCount) blockers.push("No manually approved sales exist for this month");

  return {
    canMarkAccurate: blockers.length === 0,
    approvedCount,
    unresolvedCount,
    blockers,
  };
}

export function formatCommissionRate(rate) {
  return `${Number((rate * 100).toFixed(2))}%`;
}

