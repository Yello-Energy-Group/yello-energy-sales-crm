export function calculateContractExtraSummary(extras) {
  return extras.reduce((summary, extra) => {
    if (!Number.isFinite(extra.quantity) || extra.quantity <= 0) throw new Error("Extra quantity must be a positive number.");
    if (!Number.isFinite(extra.unitSaleValue) || extra.unitSaleValue < 0) throw new Error("Extra selling value must be zero or greater.");
    if (extra.treatment !== "Charged" && extra.treatment !== "Included") throw new Error("Extra treatment must be Charged or Included.");

    const approvedValue = extra.quantity * extra.unitSaleValue;
    if (extra.treatment === "Charged") summary.chargedSaleValue += approvedValue;
    if (extra.treatment === "Included") summary.discountApplied += approvedValue;

    if (extra.directCost === null || extra.directCost === undefined) summary.missingDirectCostCount += 1;
    else {
      if (!Number.isFinite(extra.directCost) || extra.directCost < 0) throw new Error("Extra direct cost must be zero or greater.");
      summary.directCostTotal += extra.quantity * extra.directCost;
    }

    return summary;
  }, {
    chargedSaleValue: 0,
    discountApplied: 0,
    directCostTotal: 0,
    missingDirectCostCount: 0,
    commissionEligibleExtrasValue: 0,
  });
}

export function calculateDealDiscount({ fullGpPrice, soldDealPrice, chargedExtrasValue, extrasNotChargedValue }) {
  for (const [label, value] of Object.entries({ soldDealPrice, chargedExtrasValue, extrasNotChargedValue })) {
    if (!Number.isFinite(value) || value < 0) throw new Error(`${label} must be zero or greater.`);
  }

  const soldPackagePrice = soldDealPrice - chargedExtrasValue;
  if (soldPackagePrice < 0) throw new Error("Charged extras cannot exceed the sold deal price.");
  if (fullGpPrice === null || fullGpPrice === undefined) {
    return { soldPackagePrice, priceDiscount: null, extrasNotChargedValue, totalDiscountApplied: null };
  }
  if (!Number.isFinite(fullGpPrice) || fullGpPrice < 0) throw new Error("Full GP price must be zero or greater.");

  const priceDiscount = Math.max(fullGpPrice - soldPackagePrice, 0);
  return {
    soldPackagePrice,
    priceDiscount,
    extrasNotChargedValue,
    totalDiscountApplied: priceDiscount + extrasNotChargedValue,
  };
}
