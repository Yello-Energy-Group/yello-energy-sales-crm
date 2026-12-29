import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  ACTIVITY_SOURCES,
  appendActivityEvent,
  calculateDelayMinutes,
  createActivityEvent,
  formatCallDuration,
  sortActivityEventsChronologically,
} from "../lib/activity-log.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const page = readFileSync(join(root, "app", "client-activity", "page.tsx"), "utf8");

assert.deepEqual(ACTIVITY_SOURCES, ["Call", "SMS", "Change Field", "WhatsApp", "Email", "Calendar", "Document", "Notification", "System"]);
assert.equal(formatCallDuration(89), "1 minute 29 seconds");
assert.equal(calculateDelayMinutes("2026-10-12T10:00:00+11:00", "2026-10-12T11:00:00+11:00"), 60);

const base = createActivityEvent({
  eventId: "EVT-001",
  clientId: "CID-001245",
  occurredAt: "2026-10-11T09:50:00+11:00",
  person: "Jack",
  source: "Call",
  direction: "Outbound",
  whatHappened: "Outbound call made — 1 minute 29 seconds.",
  sourceReference: "PABX-001",
});
assert.equal(Object.isFrozen(base), true, "Saved events must be immutable in application memory.");
assert.throws(() => createActivityEvent({ ...base, eventId: "", sourceReference: "PABX-002" }), /eventId is required/);
assert.throws(() => createActivityEvent({ ...base, eventId: "EVT-002", source: "Phone" }), /source is not approved/);
assert.throws(() => createActivityEvent({ ...base, eventId: "EVT-002", occurredAt: "not-a-date" }), /valid timestamp/);
assert.throws(() => createActivityEvent({ ...base, eventId: "EVT-002", direction: null }), /Call events require/);
assert.throws(() => createActivityEvent({ ...base, eventId: "EVT-002", previousValue: "New", newValue: null }), /both previousValue and newValue/);

const oneEvent = appendActivityEvent([], base);
assert.equal(Object.isFrozen(oneEvent), true, "Appending must return a new frozen collection.");
assert.equal(oneEvent.length, 1);
assert.throws(() => appendActivityEvent(oneEvent, { ...base }), /Duplicate Event ID/);
assert.throws(() => appendActivityEvent(oneEvent, { ...base, eventId: "EVT-002" }), /Duplicate source reference/);
assert.throws(() => appendActivityEvent(oneEvent, { ...base, eventId: "EVT-002", clientId: "CID-OTHER", sourceReference: "PABX-002" }), /another client/);
assert.throws(() => appendActivityEvent(oneEvent, { ...base, eventId: "EVT-002", sourceReference: "PABX-002", correctsEventId: "EVT-MISSING" }), /Correction target was not found/);

const later = createActivityEvent({ ...base, eventId: "EVT-002", sourceReference: "PABX-002", occurredAt: "2026-10-11T11:00:00+11:00" });
assert.deepEqual(sortActivityEventsChronologically([later, base]).map((event) => event.eventId), ["EVT-001", "EVT-002"]);

for (const protectedText of [
  "Date & Time",
  "Responsible",
  "Source",
  "What Happened",
  "MANAGEMENT VIEW",
  "Append-only record",
  "No edit or delete action is available",
  "Newest to oldest",
]) assert.ok(page.includes(protectedText), `Missing protected Activity Log text: ${protectedText}`);

assert.ok(!page.includes(">Edit<") && !page.includes(">Delete<"), "The Activity Log must not expose edit or delete controls.");
assert.ok(!page.includes("localStorage"), "Audit data must not pretend browser storage is authoritative.");

console.log("Client Activity Log validation and immutability checks passed.");
