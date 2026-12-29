export type ActivitySource =
  | "Call"
  | "SMS"
  | "Change Field"
  | "WhatsApp"
  | "Email"
  | "Calendar"
  | "Document"
  | "Notification"
  | "System";

export type ActivityDirection = "Inbound" | "Outbound" | "System";
export type ActivityIntegrityStatus = "Verified" | "Pending Match" | "Corrected" | "Voided";

export type ActivityEventInput = {
  eventId: string;
  clientId: string;
  occurredAt: string | Date;
  person: string;
  source: ActivitySource;
  whatHappened: string;
  sourceReference?: string | null;
  direction?: ActivityDirection | null;
  scheduledAt?: string | Date | null;
  actualAt?: string | Date | null;
  previousValue?: string | null;
  newValue?: string | null;
  evidenceLink?: string | null;
  integrityStatus?: ActivityIntegrityStatus;
  correctsEventId?: string | null;
};

export type ActivityEvent = Readonly<{
  eventId: string;
  clientId: string;
  occurredAt: string;
  person: string;
  source: ActivitySource;
  whatHappened: string;
  sourceReference: string | null;
  direction: ActivityDirection | null;
  scheduledAt: string | null;
  actualAt: string | null;
  delayMinutes: number | null;
  previousValue: string | null;
  newValue: string | null;
  evidenceLink: string | null;
  integrityStatus: ActivityIntegrityStatus;
  correctsEventId: string | null;
}>;

export const ACTIVITY_SOURCES: readonly ActivitySource[];
export const ACTIVITY_DIRECTIONS: readonly ActivityDirection[];
export const ACTIVITY_INTEGRITY_STATES: readonly ActivityIntegrityStatus[];
export function calculateDelayMinutes(scheduledAt?: string | Date | null, actualAt?: string | Date | null): number | null;
export function createActivityEvent(input: ActivityEventInput): ActivityEvent;
export function appendActivityEvent(existingEvents: readonly ActivityEvent[], input: ActivityEventInput): readonly ActivityEvent[];
export function sortActivityEventsChronologically(events: readonly ActivityEvent[]): ActivityEvent[];
export function formatCallDuration(totalSeconds: number): string;
