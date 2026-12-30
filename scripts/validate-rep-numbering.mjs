import assert from "node:assert/strict";
import { allocationYear, annualLeadAllocations, reserveRepNumber } from "../lib/leads/rep-numbering.ts";

const values = new Map();
globalThis.localStorage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
const december = "2026-12-31T12:59:59Z";
const january = "2026-12-31T13:00:00Z";
assert.equal(allocationYear(january), "2027");
assert.equal(await reserveRepNumber("L", "first", "Jack", december), "Jack-26-L0001");
const numbers = await Promise.all(["second", "third", "third"].map(key => reserveRepNumber("L", key, "Jack", january)));
assert.deepEqual(numbers, ["Jack-27-L0001", "Jack-27-L0002", "Jack-27-L0002"]);
assert.equal(await reserveRepNumber("L", "first", "Sam", january), "Jack-26-L0001");
assert.equal(await reserveRepNumber("L", "sam-lead", "Sam", january), "Sam-27-L0001");
assert.equal(await reserveRepNumber("D", "third", "Jack", january), "Jack-27-D0001");
assert.equal(await reserveRepNumber("D", "followup:third", "Jack", january), "Jack-27-D0002");

const leads = [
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
