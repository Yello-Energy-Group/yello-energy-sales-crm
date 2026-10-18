import { contractSystemTypes, getProductGroupsForSystemType } from "../lib/product-system-groups.mjs";

const expected = {
  "PV Only": ["pv", "inverter"],
  "Battery Only": ["inverter", "battery"],
  "Cabinet Only": ["inverter", "cabinet"],
  "EV Only": ["ev"],
  "PV + Battery": ["pv", "inverter", "battery"],
  "PV + EV": ["pv", "inverter", "ev"],
  "Battery + EV": ["inverter", "battery", "ev"],
  "Cabinet + PV": ["pv", "inverter", "cabinet"],
  "Cabinet + EV": ["inverter", "cabinet", "ev"],
  "PV + Battery + EV": ["pv", "inverter", "battery", "ev"],
  "Cabinet + PV + EV": ["pv", "inverter", "cabinet", "ev"],
};

if (contractSystemTypes.length !== Object.keys(expected).length) throw new Error("The approved System Type list is incomplete or contains duplicates.");

for (const [systemType, enabledGroups] of Object.entries(expected)) {
  const groups = getProductGroupsForSystemType(systemType);
  for (const group of ["pv", "inverter", "battery", "cabinet", "ev"]) {
    if (groups[group] !== enabledGroups.includes(group)) throw new Error(`${systemType} has an incorrect ${group} product-group rule.`);
  }
  if (groups.pv && !groups.inverter) throw new Error(`${systemType} includes PV without its inverter group.`);
}

let failedSafely = false;
try { getProductGroupsForSystemType("Unknown System"); } catch { failedSafely = true; }
if (!failedSafely) throw new Error("Unknown System Types must fail safely.");

console.log("All approved System Type product-group combinations passed.");
