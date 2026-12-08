"use client";

import Image from "next/image";
import Link from "@/components/review-link";
import { CrmSidebarNav } from "@/components/crm-sidebar-nav";
import { useReviewAdmission } from "@/lib/hosting/browser-admission";
import { hostedReview } from "@/lib/hosting/profile";
import { useMemo, useState } from "react";
import {
  ACTIVITY_SOURCES,
  appendActivityEvent,
  formatCallDuration,
  sortActivityEventsChronologically,
  type ActivityEvent,
  type ActivitySource,
} from "@/lib/activity-log.mjs";
import styles from "./client-activity.module.css";
import layout from "./client-activity-overrides.module.css";

const clientId = "CID-001245";
const activityPeople = ["All", "Jack", "Jaya", "Alex", "Nathan", "Sam", "Vick", "Phillip", "Charisma", "System", "Client"] as const;
const salesStages = ["Lead Created", "Nurture", "Rejected", "Approved", "Deal", "Deal Lost", "Sale Submitted"] as const;
const furthestStage = "Approved";
const reachedStages = new Set(["Lead Created", "Nurture", "Approved"]);

const seedEvents = [
  {
    eventId: "EVT-001",
    clientId,
    occurredAt: "2026-10-11T09:10:00+11:00",
    person: "System",
    source: "System",
    direction: "System",
    whatHappened: "Lead PL-001245 created and connected to the permanent Client ID.",
    sourceReference: "CRM:PL-001245:CREATED",
  },
  {
    eventId: "EVT-002",
    clientId,
    occurredAt: "2026-10-11T09:50:00+11:00",
    person: "Jack",
    source: "Call",
    direction: "Outbound",
    whatHappened: `Outbound call made — ${formatCallDuration(89)}.`,
    sourceReference: "PABX-PREVIEW-984201",
  },
  {
    eventId: "EVT-003",
    clientId,
    occurredAt: "2026-10-11T10:15:00+11:00",
    person: "Client",
    source: "WhatsApp",
    direction: "Inbound",
    whatHappened: "Client replied to Jack and requested package information.",
    sourceReference: "WA-PREVIEW-32019",
  },
  {
    eventId: "EVT-004",
    clientId,
    occurredAt: "2026-10-11T10:22:00+11:00",
    person: "Jack",
    source: "Change Field",
    whatHappened: "Lead Status changed from New to Contacted.",
    previousValue: "New",
    newValue: "Contacted",
    sourceReference: "CRM-AUDIT-11022",
  },
  {
    eventId: "EVT-005",
    clientId,
    occurredAt: "2026-10-11T14:00:00+11:00",
    person: "System",
    source: "Calendar",
    direction: "System",
    whatHappened: "Follow-up scheduled for 12 Oct 2026 at 10:00 AM.",
    scheduledAt: "2026-10-12T10:00:00+11:00",
    sourceReference: "CAL-PREVIEW-771",
  },
  {
    eventId: "EVT-006",
    clientId,
    occurredAt: "2026-10-12T09:45:00+11:00",
    person: "System",
    source: "System",
    direction: "System",
    whatHappened: "Follow-up reminder sent to Jack 15 minutes before the due time.",
    scheduledAt: "2026-10-12T10:00:00+11:00",
    sourceReference: "REM-PREVIEW-771",
  },
  {
    eventId: "EVT-007",
    clientId,
    occurredAt: "2026-10-12T11:00:00+11:00",
    person: "Jack",
    source: "Call",
    direction: "Outbound",
    whatHappened: `Outbound follow-up call made — ${formatCallDuration(214)}. Completed 60 minutes late.`,
    scheduledAt: "2026-10-12T10:00:00+11:00",
    actualAt: "2026-10-12T11:00:00+11:00",
    sourceReference: "PABX-PREVIEW-984266",
  },
  {
    eventId: "EVT-008",
    clientId,
    occurredAt: "2026-10-12T11:08:00+11:00",
    person: "Jack",
    source: "Email",
    direction: "Outbound",
    whatHappened: "Package summary emailed to the client after the follow-up call.",
    sourceReference: "EMAIL-PREVIEW-5521",
  },
] as const;

let previewLog: readonly ActivityEvent[] = Object.freeze([]);
for (const event of seedEvents) previewLog = appendActivityEvent(previewLog, event);
const orderedPreviewLog = Object.freeze(sortActivityEventsChronologically(previewLog));
const newestFirstPreviewLog = Object.freeze([...orderedPreviewLog].reverse());

const sourceSymbols: Record<ActivitySource, string> = {
  Call: "☎",
  SMS: "S",
  "Change Field": "↺",
  WhatsApp: "W",
  Email: "✉",
  Calendar: "□",
  Document: "▤",
  System: "◆",
};

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat("en-AU", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "Australia/Sydney",
  }).format(new Date(value));
}

type ActivityFilters = { query: string; source: "All" | ActivitySource; person: string };

function matchesFilters(event: ActivityEvent, { query, source, person }: ActivityFilters) {
  const needle = query.trim().toLocaleLowerCase();
  return (source === "All" || event.source === source) &&
    (person === "All" || event.person === person) &&
    (!needle ||
      event.whatHappened.toLocaleLowerCase().includes(needle) ||
      event.eventId.toLocaleLowerCase().includes(needle) ||
      event.sourceReference?.toLocaleLowerCase().includes(needle));
}

export default function ClientActivityPage() {
  const { open: admitSelection, cancel: cancelSelection } = useReviewAdmission();
  const [query, setQuery] = useState("");
  const [source, setSource] = useState<"All" | ActivitySource>("All");
  const [person, setPerson] = useState("All");
  const [selectedEventId, setSelectedEventId] = useState(newestFirstPreviewLog.at(0)?.eventId ?? "");
  const [detailAdmitted, setDetailAdmitted] = useState(true);

  const filteredEvents = useMemo(() => newestFirstPreviewLog.filter(
    (event) => matchesFilters(event, { query, source, person }),
  ), [person, query, source]);
  const explicitlySelected = filteredEvents.find((event) => event.eventId === selectedEventId);
  // A hosted filter can hide evidence, but opening another event requires fresh admission.
  const selectedEvent = hostedReview
    ? detailAdmitted ? explicitlySelected : null
    : explicitlySelected ?? filteredEvents.at(0);

  function updateFilters(changes: Partial<ActivityFilters>) {
    cancelSelection();
    const next = { query, source, person, ...changes };
    setQuery(next.query);
    setSource(next.source);
    setPerson(next.person);
    if (!hostedReview) return;

    const visibleSelection = newestFirstPreviewLog.some(
      (event) => event.eventId === selectedEventId && matchesFilters(event, next),
    );
    if (!visibleSelection) setDetailAdmitted(false);
    else if (!detailAdmitted) void admitSelection(() => setDetailAdmitted(true));
  }

  return (
    <main className={styles.page}>
      <aside className={styles.sidebar}>
        <Link href="/lead-management" className={styles.logo} aria-label="Yello Energy management home">
          <Image src="/yello-energy-group-logo.jpg" alt="Yello Energy Group" width={529} height={139} priority />
        </Link>
        <CrmSidebarNav active="activity" activeClass={styles.active} view="management" />
        <section className={styles.accessBoundary}>
          <b>MANAGEMENT VIEW</b>
          <span>The full audit timeline is not available in the rep workspace.</span>
        </section>
      </aside>

      <section className={styles.workspace}>
        <header className={styles.hero}>
          <div>
            <span>CLIENT ACTIVITY LOG · REVIEW BUILD</span>
            <h1>Aarav Sharma</h1>
            <p>Every client transaction, preserved in one chronological timeline.</p>
          </div>
          <div className={styles.identifiers}>
            <b>CID-001245</b><b>AL-001245</b><b>DEAL-001245</b><b>YEG-001245</b>
          </div>
        </header>

        <div className={`${styles.previewNotice} ${layout.redBanner}`}>
          <b>REVIEW DATA ONLY</b>
          <span>This screen demonstrates the approved structure. Live events will come from authenticated CRM and approved integrations.</span>
        </div>

        <section className={layout.stagePanel} aria-label="Client sales stage progress">
          <div className={layout.stageHeading}>
            <div><span>CLIENT JOURNEY</span><strong>Furthest stage reached</strong></div>
            <b>{furthestStage}</b>
          </div>
          <ol className={layout.stageTrack}>
            {salesStages.map((stage, index) => {
              const reached = reachedStages.has(stage);
              const current = stage === furthestStage;
              const connected = index > 0 && reached && reachedStages.has(salesStages[index - 1]);
              return (
                <li key={stage} className={`${reached ? layout.reached : ""} ${current ? layout.current : ""} ${connected ? layout.connected : ""}`}>
                  <i>{reached ? "✓" : index + 1}</i><span>{stage}</span>
                </li>
              );
            })}
          </ol>
        </section>

        <section className={styles.controls} aria-label="Activity filters">
          <label className={styles.search}>
            <span>Search activity</span>
            <input className={layout.filterControl} value={query} onChange={(event) => updateFilters({ query: event.target.value })} placeholder="Search what happened or reference" />
          </label>
          <label>
            <span>Source</span>
            <select className={layout.filterControl} value={source} onChange={(event) => updateFilters({ source: event.target.value as "All" | ActivitySource })}>
              <option>All</option>
              {ACTIVITY_SOURCES.map((item) => <option key={item}>{item}</option>)}
            </select>
          </label>
          <label>
            <span>Person</span>
            <select className={layout.filterControl} value={person} onChange={(event) => updateFilters({ person: event.target.value })}>
              {activityPeople.map((item) => <option key={item}>{item}</option>)}
            </select>
          </label>
          <div className={styles.orderNote}><b>CHRONOLOGICAL</b><span>Newest to oldest</span></div>
        </section>

        <section className={`${styles.contentGrid} ${layout.fullWidthGrid}`}>
          <aside className={`${styles.evidencePanel} ${layout.evidenceTop}`} aria-live="polite">
            <header><div><span>PROTECTED EVIDENCE</span><h2>Event Details</h2></div></header>
            {selectedEvent ? (
              <div className={`${styles.evidenceBody} ${layout.compactEvidence}`}>
                <div className={`${styles.verified} ${layout.redVerified}`}><b>{selectedEvent.integrityStatus}</b><span>Append-only record</span></div>
                <dl>
                  <div><dt>Event ID</dt><dd>{selectedEvent.eventId}</dd></div>
                  <div><dt>Client ID</dt><dd>{selectedEvent.clientId}</dd></div>
                  <div><dt>Direction</dt><dd>{selectedEvent.direction ?? "Not applicable"}</dd></div>
                  <div><dt>Source Reference</dt><dd>{selectedEvent.sourceReference ?? "Not supplied"}</dd></div>
                  <div><dt>Scheduled</dt><dd>{selectedEvent.scheduledAt ? formatDateTime(selectedEvent.scheduledAt) : "Not applicable"}</dd></div>
                  <div><dt>Actual</dt><dd>{selectedEvent.actualAt ? formatDateTime(selectedEvent.actualAt) : "Not applicable"}</dd></div>
                  <div><dt>Timing</dt><dd>{selectedEvent.delayMinutes === null ? "Not applicable" : selectedEvent.delayMinutes === 0 ? "On time" : selectedEvent.delayMinutes > 0 ? `${selectedEvent.delayMinutes} minutes late` : `${Math.abs(selectedEvent.delayMinutes)} minutes early`}</dd></div>
                  {selectedEvent.previousValue !== null && <div><dt>Field Change</dt><dd>{selectedEvent.previousValue} → {selectedEvent.newValue}</dd></div>}
                </dl>
                <footer>No edit or delete action is available. Corrections must create a new linked event.</footer>
              </div>
            ) : <p className={styles.emptyEvidence}>Choose an event to inspect its protected evidence.</p>}
          </aside>

          <div className={styles.timelinePanel}>
            <header>
              <div><span>PERMANENT CLIENT RECORD</span><h2>Activity Timeline</h2></div>
              <b>{filteredEvents.length} EVENTS</b>
            </header>
            <div className={styles.columnHead} aria-hidden="true">
              <span>{"Date & Time"}</span><span>Person</span><span>Source</span><span>What Happened</span>
            </div>
            <ol className={styles.timeline}>
              {filteredEvents.map((event) => (
                <li key={event.eventId}>
                  <button
                    className={event.eventId === selectedEvent?.eventId ? styles.selected : ""}
                    onClick={() => void admitSelection(() => {
                      setSelectedEventId(event.eventId);
                      setDetailAdmitted(true);
                    })}
                    aria-label={`Open evidence for ${event.source} event at ${formatDateTime(event.occurredAt)}`}
                  >
                    <time dateTime={event.occurredAt}>{formatDateTime(event.occurredAt)}</time>
                    <strong>{event.person}</strong>
                    <span className={`${styles.sourceBadge} ${styles[`source${event.source.replace(" ", "")}`]}`}>
                      <i>{sourceSymbols[event.source]}</i>{event.source}
                    </span>
                    <span className={styles.summary}>{event.whatHappened}</span>
                  </button>
                </li>
              ))}
              {filteredEvents.length === 0 && <li className={styles.empty}>No activity matches the current filters.</li>}
            </ol>
          </div>
        </section>
      </section>
    </main>
  );
}
