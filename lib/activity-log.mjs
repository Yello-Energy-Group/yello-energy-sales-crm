export const ACTIVITY_SOURCES = Object.freeze([
  "Call",
  "SMS",
  "Change Field",
  "WhatsApp",
  "Email",
  "Calendar",
  "Document",
  "Notification",
  "System",
]);

export const ACTIVITY_DIRECTIONS = Object.freeze(["Inbound", "Outbound", "System"]);
export const ACTIVITY_INTEGRITY_STATES = Object.freeze(["Verified", "Pending Match", "Corrected", "Voided"]);

function requiredText(value, field, maxLength = 500) {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new TypeError(`${field} is required.`);
  }
  const normalized = value.trim();
  if (normalized.length > maxLength) throw new RangeError(`${field} exceeds ${maxLength} characters.`);
  return normalized;
}

function optionalText(value, field, maxLength = 500) {
  if (value === undefined || value === null || value === "") return null;
  return requiredText(value, field, maxLength);
}

function isoTimestamp(value, field, required = false) {
  if (value === undefined || value === null || value === "") {
    if (required) throw new TypeError(`${field} is required.`);
    return null;
  }
  const timestamp = new Date(value);
  if (Number.isNaN(timestamp.getTime())) throw new TypeError(`${field} must be a valid timestamp.`);
  return timestamp.toISOString();
}

function approvedValue(value, field, allowed, required = false) {
  if (value === undefined || value === null || value === "") {
    if (required) throw new TypeError(`${field} is required.`);
    return null;
  }
  if (!allowed.includes(value)) throw new TypeError(`${field} is not approved: ${value}`);
  return value;
}

export function calculateDelayMinutes(scheduledAt, actualAt) {
  const scheduled = isoTimestamp(scheduledAt, "scheduledAt");
  const actual = isoTimestamp(actualAt, "actualAt");
  if (!scheduled || !actual) return null;
  return Math.round((new Date(actual).getTime() - new Date(scheduled).getTime()) / 60_000);
}

export function createActivityEvent(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new TypeError("Activity event input must be an object.");
  }

  const occurredAt = isoTimestamp(input.occurredAt, "occurredAt", true);
  const scheduledAt = isoTimestamp(input.scheduledAt, "scheduledAt");
  const actualAt = isoTimestamp(input.actualAt, "actualAt");
  const direction = approvedValue(input.direction, "direction", ACTIVITY_DIRECTIONS);
  const integrityStatus = approvedValue(
    input.integrityStatus ?? "Verified",
    "integrityStatus",
    ACTIVITY_INTEGRITY_STATES,
    true,
  );

  const event = {
    eventId: requiredText(input.eventId, "eventId", 100),
    clientId: requiredText(input.clientId, "clientId", 100),
    occurredAt,
    person: requiredText(input.person, "person", 120),
    source: approvedValue(input.source, "source", ACTIVITY_SOURCES, true),
    whatHappened: requiredText(input.whatHappened, "whatHappened", 500),
    sourceReference: optionalText(input.sourceReference, "sourceReference", 200),
    direction,
    scheduledAt,
    actualAt,
    delayMinutes: calculateDelayMinutes(scheduledAt, actualAt),
    previousValue: optionalText(input.previousValue, "previousValue", 500),
    newValue: optionalText(input.newValue, "newValue", 500),
    evidenceLink: optionalText(input.evidenceLink, "evidenceLink", 2_000),
    integrityStatus,
    correctsEventId: optionalText(input.correctsEventId, "correctsEventId", 100),
  };

  if (event.source === "Call" && !event.direction && event.integrityStatus !== "Pending Match") {
    throw new TypeError("Call events require an inbound or outbound direction.");
  }
  if (event.source === "System" && event.direction && event.direction !== "System") {
    throw new TypeError("System events may only use the System direction.");
  }
  if ((event.previousValue === null) !== (event.newValue === null)) {
    throw new TypeError("Field changes require both previousValue and newValue.");
  }
  if (event.correctsEventId && event.correctsEventId === event.eventId) {
    throw new TypeError("An event cannot correct itself.");
  }

  return Object.freeze(event);
}

export function appendActivityEvent(existingEvents, input) {
  if (!Array.isArray(existingEvents)) throw new TypeError("existingEvents must be an array.");
  const event = createActivityEvent(input);

  if (existingEvents.some((candidate) => candidate.eventId === event.eventId)) {
    throw new Error(`Duplicate Event ID: ${event.eventId}`);
  }
  if (
    event.sourceReference &&
    existingEvents.some(
      (candidate) => candidate.source === event.source && candidate.sourceReference === event.sourceReference,
    )
  ) {
    throw new Error(`Duplicate source reference: ${event.sourceReference}`);
  }
  if (existingEvents.length > 0 && existingEvents.some((candidate) => candidate.clientId !== event.clientId)) {
    throw new Error("A client Activity Log cannot contain events belonging to another client.");
  }
  if (event.correctsEventId && !existingEvents.some((candidate) => candidate.eventId === event.correctsEventId)) {
    throw new Error(`Correction target was not found: ${event.correctsEventId}`);
  }

  return Object.freeze([...existingEvents, event]);
}

export function sortActivityEventsChronologically(events) {
  if (!Array.isArray(events)) throw new TypeError("events must be an array.");
  return [...events].sort(
    (left, right) =>
      new Date(left.occurredAt).getTime() - new Date(right.occurredAt).getTime() ||
      left.eventId.localeCompare(right.eventId),
  );
}

export function formatCallDuration(totalSeconds) {
  if (!Number.isInteger(totalSeconds) || totalSeconds < 0) {
    throw new TypeError("Call duration must be a non-negative whole number of seconds.");
  }
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes} minute${minutes === 1 ? "" : "s"} ${seconds} second${seconds === 1 ? "" : "s"}`;
}
