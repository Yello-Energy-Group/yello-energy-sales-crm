import assert from "node:assert/strict";
import { calculateRackingKitCount, calculateRailCount } from "../lib/racking-calculations.mjs";

assert.equal(calculateRailCount(20), 11, "20 panels require 11 rails");
assert.equal(calculateRackingKitCount(20), 3, "20 panels require 3 racking kits");
assert.equal(calculateRailCount(23), 13, "23 panels require 13 rails");
assert.equal(calculateRackingKitCount(23), 3, "23 panels require 3 racking kits");
assert.equal(calculateRailCount(8), 5, "8 panels require 5 rails");
assert.equal(calculateRackingKitCount(8), 1, "8 panels require 1 racking kit");
assert.equal(calculateRailCount(0), 0, "No panels require no rails");
assert.equal(calculateRackingKitCount(0), 0, "No panels require no racking kits");
assert.throws(() => calculateRailCount(2.5), /whole number/);
assert.throws(() => calculateRackingKitCount(-1), /non-negative/);

console.log("Racking rail and kit calculation checks passed.");
