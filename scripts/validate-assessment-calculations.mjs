import assert from "node:assert/strict";
import { calculateAverageUsageRate, calculateFullSiteUsage, inflatedValue, panelOutputFactor } from "../lib/assessment-calculations.ts";

assert.equal(calculateAverageUsageRate({ usageCharges:360, importedKwh:1200 }), 0.3);
assert.equal(calculateAverageUsageRate({ usageCharges:0, importedKwh:0 }), null);
assert.equal(calculateFullSiteUsage({ gridImportKwh:6000, estimatedSolarProductionKwh:8000, netExportKwh:3000, removeExistingSolar:true }), 11000);
assert.equal(calculateFullSiteUsage({ gridImportKwh:6000, estimatedSolarProductionKwh:8000, netExportKwh:3000, removeExistingSolar:false }), 6000);
assert.equal(panelOutputFactor(1), 0.99);
assert.ok(Math.abs(panelOutputFactor(2) - 0.98604) < 1e-10);
assert.equal(inflatedValue(1000, 2), 1040);

console.log("Assessment rate, existing-solar reconstruction, inflation and degradation rules passed.");
