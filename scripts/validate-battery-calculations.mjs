import assert from "node:assert/strict";
import { calculateBatteryUnitCount } from "../lib/battery-calculations.mjs";

assert.equal(calculateBatteryUnitCount(20, 5), 4, "20 kWh divided by 5 kWh requires 4 battery units");
assert.equal(calculateBatteryUnitCount(25, 5), 5, "25 kWh divided by 5 kWh requires 5 battery units");
assert.equal(calculateBatteryUnitCount(24.9, 8.3), 3, "24.9 kWh divided by the exact GoodWe 8.3 kWh inventory unit requires 3 battery units");
assert.throws(() => calculateBatteryUnitCount(20, 6), /divide exactly/);
assert.throws(() => calculateBatteryUnitCount(0, 5), /greater than zero/);
assert.throws(() => calculateBatteryUnitCount(20, 0), /greater than zero/);

console.log("Battery unit quantity calculation checks passed.");
