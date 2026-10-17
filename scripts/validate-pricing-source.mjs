import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const snapshot = JSON.parse(await readFile(new URL("../data/pricing/pv-prices.2026-10-15.json", import.meta.url), "utf8"));
assert.equal(snapshot.schemaVersion, 1);
assert.equal(snapshot.source.sheetName, "PV Prices");
assert.equal(snapshot.packages.length, 41);

const ids = new Set();
for (const item of snapshot.packages) {
  assert(!ids.has(item.id), `duplicate id ${item.id}`);
  ids.add(item.id);
  assert(Math.abs(item.systemSizeKw - item.panelWattage * item.panelCount / 1000) < 0.001, `${item.id}: size mismatch`);
  assert.equal(item.costs.stockCostCents, item.costs.panelCostCents + item.costs.inverterCostCents + item.costs.rackingCostCents + item.costs.otherMaterialCostCents, `${item.id}: stock cost mismatch`);
  assert.equal(item.costs.directCostCents, item.costs.stockCostCents + item.costs.electricianCostCents + item.costs.technicianCostCents + item.costs.commissionCents + item.costs.siteCostCents, `${item.id}: direct cost mismatch`);
  assert.equal(item.netCostCents, item.costs.directCostCents - item.rebate.stcValueCents, `${item.id}: net cost mismatch`);
  assert.equal(item.costs.commissionCents, Math.round(item.pricing.fullGpPriceCents * 0.05), `${item.id}: commission mismatch`);
  for (const level of ["full", "rep", "minimum"]) {
    const prefix = level === "minimum" ? "minimumGp" : `${level}Gp`;
    const price = item.pricing[`${prefix}PriceCents`];
    const value = item.pricing[`${prefix}ValueCents`];
    const percent = item.pricing[`${prefix}Percent`];
    assert.equal(value, price - item.netCostCents, `${item.id}: ${level} GP value mismatch`);
    assert.equal(percent, Math.round(value / price * 100), `${item.id}: ${level} GP percent mismatch`);
  }
}

console.log(`Validated ${snapshot.packages.length} approved PV packages from ${snapshot.source.sourceVersion}.`);
