import type { ControlledPricingSnapshot, ControlledPvPackage } from "./contracts";

const CENT_TOLERANCE = 1;
function assert(condition: boolean, message: string): asserts condition { if (!condition) throw new Error(`Pricing source validation failed: ${message}`); }
function near(actual: number, expected: number) { return Math.abs(actual - expected) <= CENT_TOLERANCE; }

function validatePackage(item: ControlledPvPackage) {
  const calculatedSize = (item.panelWattage * item.panelCount) / 1000;
  assert(Math.abs(calculatedSize - item.systemSizeKw) < 0.001, `${item.id} system size does not match panel count × wattage`);
  const stockCost = item.costs.panelCostCents + item.costs.inverterCostCents + item.costs.rackingCostCents + item.costs.otherMaterialCostCents;
  assert(near(item.costs.stockCostCents, stockCost), `${item.id} stock cost does not reconcile`);
  const directCost = item.costs.stockCostCents + item.costs.electricianCostCents + item.costs.technicianCostCents + item.costs.commissionCents + item.costs.siteCostCents;
  assert(near(item.costs.directCostCents, directCost), `${item.id} direct cost does not reconcile`);
  assert(near(item.netCostCents, item.costs.directCostCents - item.rebate.stcValueCents), `${item.id} net cost does not equal direct cost less STC value`);

  const levels = [
    ["Full", item.pricing.fullGpPriceCents, item.pricing.fullGpValueCents, item.pricing.fullGpPercent],
    ["Rep", item.pricing.repGpPriceCents, item.pricing.repGpValueCents, item.pricing.repGpPercent],
    ["Minimum", item.pricing.minimumGpPriceCents, item.pricing.minimumGpValueCents, item.pricing.minimumGpPercent],
  ] as const;
  for (const [label, price, gpValue, gpPercent] of levels) {
    assert(price > 0, `${item.id} ${label} price must be positive`);
    assert(near(gpValue, price - item.netCostCents), `${item.id} ${label} GP value does not equal price less net cost`);
    assert(Math.round((gpValue / price) * 100) === gpPercent, `${item.id} ${label} GP percentage does not reconcile`);
  }
  assert(item.pricing.fullGpPriceCents >= item.pricing.repGpPriceCents, `${item.id} Rep price is above Full price`);
  assert(item.pricing.repGpPriceCents >= item.pricing.minimumGpPriceCents, `${item.id} Minimum price is above Rep price`);
  assert(near(item.costs.commissionCents, item.pricing.fullGpPriceCents * 0.05), `${item.id} commission is not 5% of Full GP price`);
}

export function validatePricingSnapshot(snapshot: ControlledPricingSnapshot) {
  assert(snapshot.schemaVersion === 1, "unsupported schema version");
  assert(snapshot.source.sheetName === "PV Prices", "unexpected source sheet");
  assert(snapshot.packages.length > 0, "no approved packages were imported");
  const ids = new Set<string>();
  for (const item of snapshot.packages) { assert(!ids.has(item.id), `duplicate package id ${item.id}`); ids.add(item.id); validatePackage(item); }
  return snapshot;
}
