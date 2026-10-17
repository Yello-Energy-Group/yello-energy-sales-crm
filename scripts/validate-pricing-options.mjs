import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const source = JSON.parse(readFileSync(resolve(here, "../data/pricing/pv-options.2026-10-15.json"), "utf8"));
const failures = [];
const assert = (condition, message) => { if (!condition) failures.push(message); };

assert(source.schemaVersion === 1, "schemaVersion must be 1");
assert(source.source?.panelRange === "PV Prices!B54:H63", "panel upgrade provenance is missing");
assert(source.source?.extrasRange === "System+AddOns!F3:K35", "extras provenance is missing");
assert(source.panelOptions?.length === 5, "expected five approved panel choices");
assert(source.inverterOptions?.length === 5, "expected five approved inverter upgrade choices");
assert(source.extras?.length === 32, "expected 32 approved extras");

const ids = [...source.panelOptions, ...source.inverterOptions, ...source.extras].map((item) => item.id);
assert(new Set(ids).size === ids.length, "pricing option ids must be unique");
assert(source.panelOptions.every((item) => item.adjustments.length === 9 && item.adjustments.every((point) => point.amountCents >= 0)), "panel adjustments must have nine non-negative approved points");
assert(source.inverterOptions.every((item) => item.amountCents >= 0), "inverter adjustments must be non-negative");
assert(source.extras.every((item) => item.amountCents >= 0 && item.defaultQuantity > 0), "extras must have valid price and quantity");

const jinko = source.panelOptions.find((item) => item.id === "panel-jinko-475");
assert(jinko?.adjustments.find((point) => point.sizeKw === 10)?.amountCents === 90000, "Jinko 10 kW upgrade must be $900");
assert(source.extras.find((item) => item.id === "tilt-kit")?.amountCents === 2000, "tilt kit must be $20 per panel");

if (failures.length) {
  console.error(failures.map((failure) => `- ${failure}`).join("\n"));
  process.exit(1);
}

console.log(`Validated ${source.panelOptions.length} panel options, ${source.inverterOptions.length} inverter options and ${source.extras.length} extras from ${source.source.sourceVersion}.`);
