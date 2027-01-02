import assert from "node:assert/strict";
import { orderDocumentRequirements } from "../lib/order-document-types.ts";

for (let mask = 0; mask < 16; mask++) {
  const commercial = Boolean(mask & 1);
  const complex = Boolean(mask & 2);
  const pvSold = Boolean(mask & 4);
  const strataManaged = Boolean(mask & 8);
  const { blockingTypes, requiredDocumentTypes } = orderDocumentRequirements({
    commercial, complex, pvSold, strataManaged
  });
  const expected = ["Signed Contract", "Site Legend", "Meter Pic"];
  if (commercial) expected.push("Landlord Approval");
  if (complex) expected.push("Single Line Diagram (SLD)", "Voltage Rise Calculation (VRC)");
  if (pvSold) expected.push("PV Design");
  assert.deepEqual(blockingTypes.sort(), expected.sort());
  if (strataManaged) expected.push("Strata Approval");
  assert.deepEqual(requiredDocumentTypes.sort(), expected.sort());
}
console.log("Passed all 16 sale document combinations.");
