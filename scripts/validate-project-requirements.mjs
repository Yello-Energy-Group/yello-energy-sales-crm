import assert from "node:assert/strict";
import { siteFileKind } from "../lib/pricing/site-file-rules.ts";
import { siteTypes, systemTypes, validatePrerequisites } from "../lib/pricing/prerequisite-rules.ts";

assert.deepEqual(siteTypes, ["Residential", "Commercial"]);
assert.deepEqual(systemTypes, ["PV", "Battery", "PV + Battery", "C&I", "EV"]);

const base = {
  dealId: "preview-residential",
  siteType: "Residential",
  systemType: "PV",
  dwellingType: "Torrens Title",
  phaseType: "Single Phase",
  roofType: "Tile",
  height: "Single",
  checksDone: true,
};

assert.equal(validatePrerequisites(base).dealId, base.dealId);
assert.throws(() => validatePrerequisites({ ...base, dwellingType: "Warehouse" }), /residential Building Type/);
assert.throws(() => validatePrerequisites({ ...base, systemType: "C&I" }), /Commercial site/);
assert.equal(validatePrerequisites({ ...base, siteType: "Commercial", systemType: "C&I", dwellingType: "Other" }).systemType, "C&I");

assert.equal(siteFileKind("John Smith", "John Smith bill.pdf"), "bill");
assert.equal(siteFileKind("John Smith", "john_smith_meter.jpg"), "meter");
assert.equal(siteFileKind("John Smith", "Another Client bill.pdf"), null);
assert.equal(siteFileKind("John Smith", "John Smith design.pdf"), null);

console.log("Validated project requirements and client file-naming rules.");
