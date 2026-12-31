import assert from "node:assert/strict";
import { allocationYear, annualLeadAllocations, latestRepNumbers, referenceLabels, reserveRepNumber } from "../lib/leads/rep-numbering.ts";

const values = new Map();
globalThis.localStorage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
const december = "2026-12-31T12:59:59Z";
const january = "2026-12-31T13:00:00Z";
assert.equal(allocationYear(january), "2027");
assert.equal(await reserveRepNumber("L", "first", "Jack", december), "Jack-26-L0001");
const numbers = await Promise.all(["second", "third", "third"].map(key => reserveRepNumber("L", key, "Jack", january)));
assert.deepEqual(numbers, ["Jack-27-L-001", "Jack-27-L-002", "Jack-27-L-002"]);
assert.equal(await reserveRepNumber("L", "first", "Sam", january), "Jack-26-L0001");
assert.equal(await reserveRepNumber("L", "sam-lead", "Sam", january), "Sam-27-L-001");
assert.equal(await reserveRepNumber("D", "third", "Jack", january), "Jack-27-D-001");
assert.equal(await reserveRepNumber("D", "followup:third", "Jack", january), "Jack-27-D-002");

const leads = [
  // Source records for the separate allocation report.
  { id: "one", leadOwner: "Jack", leadCreationDate: january },
  { id: "two", leadOwner: "Unassigned", leadCreationDate: december },
];
const transfers = [["one", "Sam"], ["one", "Jack"], ["two", "Sam"]].map(([id, assignedTo]) =>
  ({ record: { id, kind: "Lead" }, assignedTo, at: january }));
transfers.push({ record: { id: "other", kind: "Deal" }, assignedTo: "Sam", at: january });
const annual = annualLeadAllocations(leads, transfers, "2027");
assert.deepEqual([...annual.get("Jack")], ["one"]);
assert.deepEqual([...annual.get("Sam")], ["one", "two"]);
assert.equal(annualLeadAllocations(leads, transfers, "2026").size, 0);
console.log("Rep numbering, Sydney rollover, separate deal counters and unique allocated leads verified.");

for (const code of Object.keys(referenceLabels)) {
  const nextYear = "2027-12-31T13:00:00Z";
  assert.equal(await reserveRepNumber(code, "new-year", "Jack", nextYear), "Jack-28-" + code + "-501");
  assert.equal(await reserveRepNumber(code, "new-year", "Jack", nextYear), "Jack-28-" + code + "-501");
  assert.equal(await reserveRepNumber(code, "later", "Jack", nextYear), "Jack-28-" + code + "-502");
  assert.equal(await reserveRepNumber(code, "following", "Jack", "2028-12-31T13:00:00Z"), "Jack-29-" + code + "-1001");
}
assert.ok(latestRepNumbers("Jack", "2028").every(row => row.latest === row.code + "502"));
assert.ok(latestRepNumbers("Sam", "2028").every(row => row.latest === "—"));
