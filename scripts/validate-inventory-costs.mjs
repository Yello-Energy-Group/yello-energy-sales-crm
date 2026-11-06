import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { calculateDirectCost, calculateDirectCostBreakdown, calculateInventoryLineCost, calculateNearestResidentialPvMaterialCost, calculateReservedStock, calculateStockInHand, createSaleCostSnapshot, reviewInventoryPriceChange, toCents } from "../lib/inventory-costs.mjs";
import { calculateDirectLabourCostCents, calculateElectricianDays, calculateTechnicianDayRateCents, ELECTRICIAN_DAY_RATE_CENTS } from "../lib/direct-labour-costs.mjs";

assert.equal(toCents("83.10"), 8310);
assert.equal(calculateInventoryLineCost(8310, 20), 166200);
assert.equal(calculateDirectCost([{ productId: "panel", unitCostCents: 8310, quantity: 20 }, { productId: "inverter", unitCostCents: 187600, quantity: 1 }]), 353800);
assert.throws(() => calculateDirectCost([{ productId: "roofing", unitCostCents: null, quantity: 1 }]), /Missing approved cost/);

assert.deepEqual(calculateDirectCostBreakdown([
  { productId: "panel", unitCostCents: 8310, quantity: 20, costGroup: "Supplier Stock" },
  { productId: "electrical", unitCostCents: 25000, quantity: 1, costGroup: "Other Material Cost" },
]), { supplierStockCents: 166200, otherMaterialCents: 25000, totalDirectCostCents: 191200 });
assert.throws(() => calculateDirectCostBreakdown([{ productId: "unknown", unitCostCents: 100, quantity: 1, costGroup: "Wrong" }]), /Unknown cost group/);

const residentialPvSchedule = [
  { sizeKw: 6.75, costCents: 20000 }, { sizeKw: 8.1, costCents: 20000 }, { sizeKw: 10.35, costCents: 20000 },
  { sizeKw: 13.5, costCents: 30000 }, { sizeKw: 15.3, costCents: 50000 }, { sizeKw: 20.25, costCents: 60000 },
  { sizeKw: 25.2, costCents: 80000 }, { sizeKw: 30.15, costCents: 90000 }, { sizeKw: 35.1, costCents: 100000 },
];
assert.deepEqual(calculateNearestResidentialPvMaterialCost({ systemType: "PV Only", systemSizeKw: 12.8, schedule: residentialPvSchedule }), { costCents: 30000, matchedSizeKw: 13.5 });
assert.deepEqual(calculateNearestResidentialPvMaterialCost({ systemType: "PV + Battery", systemSizeKw: 10.8, schedule: residentialPvSchedule }), { costCents: 20000, matchedSizeKw: 10.35 });
assert.deepEqual(calculateNearestResidentialPvMaterialCost({ systemType: "Battery Only", systemSizeKw: null, schedule: residentialPvSchedule }), { costCents: 0, matchedSizeKw: null });
assert.equal(calculateNearestResidentialPvMaterialCost({ systemType: "PV Only", systemSizeKw: 40, schedule: residentialPvSchedule }), null);

assert.deepEqual(calculateReservedStock([
  { reservationStatus: "Reserved", lines: [{ productId: "panel", quantity: 20 }, { productId: "inverter", quantity: 1 }] },
  { reservationStatus: "Reserved", lines: [{ productId: "panel", quantity: 10 }] },
  { reservationStatus: "Released", lines: [{ productId: "panel", quantity: 5 }] },
]), { panel: 30, inverter: 1 });
assert.equal(calculateStockInHand(40, 30), 10);
assert.equal(calculateStockInHand(null, 30), null);

const review = reviewInventoryPriceChange({ currentCostCents: 8310, proposedCostCents: 8500, note: "Supplier update" });
assert.deepEqual(review, { currentCostCents: 8310, proposedCostCents: 8500, differenceCents: 190, note: "Supplier update" });
assert.throws(() => reviewInventoryPriceChange({ currentCostCents: 8310, proposedCostCents: 8500, note: "" }), /source or reason/i);

assert.equal(ELECTRICIAN_DAY_RATE_CENTS, 70000);
assert.equal(calculateElectricianDays(70000), 1);
assert.equal(calculateElectricianDays(140000), 2);
assert.equal(calculateElectricianDays(350000), 5);
assert.throws(() => calculateElectricianDays(80000), /reconcile/);
assert.equal(calculateTechnicianDayRateCents(3, 360000), 120000);
assert.equal(calculateDirectLabourCostCents({ electricianCostCents: 140000, technicianCostCents: 360000 }), 500000);

const estimate = createSaleCostSnapshot({ saleId: "YEG-001245", directCostCents: 353800, stage: "Estimated", recordedAt: "2026-10-19T22:00:00+11:00" });
assert.equal(estimate.stage, "Estimated");
assert.equal(Object.isFrozen(estimate), true);
assert.throws(() => createSaleCostSnapshot({ saleId: "YEG-001245", directCostCents: 353800, stage: "Pending", recordedAt: "2026-10-19T22:00:00+11:00" }), /Estimated or Accurate/);

const inventoryPage = await readFile(new URL("../app/inventory/page.tsx", import.meta.url), "utf8");
const contractorsPage = await readFile(new URL("../app/contractors/page.tsx", import.meta.url), "utf8");
assert.match(inventoryPage, /Extras &amp; Add-ons/);
assert.match(inventoryPage, /upgraded panels, upgraded inverters, EV chargers, gateways and smart meters/);
assert.match(inventoryPage, /extra cable runs, panel removal, smoke alarms/);
assert.match(inventoryPage, /An Add-on only reserves stock when it maps to a controlled physical inventory item/);
assert.match(contractorsPage, /Missing or unreconciled labour inputs block accurate GP/);
assert.match(contractorsPage, /Electrician Days/);
assert.match(contractorsPage, /Anil, Vinus and Kush/);

console.log("Inventory cost register, protected price change and sale cost snapshots validated.");
