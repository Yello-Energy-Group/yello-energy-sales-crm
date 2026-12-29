"use client";

import { crmDateFormatter } from "@/lib/crm-date.mjs";
import Image from "next/image";
import Link from "@/components/review-link";
import { CrmSidebarNav } from "@/components/crm-sidebar-nav";
import { useReviewAdmission } from "@/lib/hosting/browser-admission";
import { hostedReview } from "@/lib/hosting/profile";
import { useEffect, useMemo, useState } from "react";
import { RegisterPeriodSelects } from "@/components/register-period-selects";
import { fitsRegisterPeriod } from "@/lib/register-period";
import { readClientProfileHistory, readSavedProfiles, type FoundationProfile } from "@/lib/client-foundation";
import { activityResponsible, attributedLeadWorkEntries, loadCreatedRepLeads, loadLeadWorkEntries, loadQualifiedLeads, loadRepWorkspace } from "@/lib/leads/rep-workspace-storage";
import { clientIdForLead } from "@/lib/client-register";
import { dealWork } from "@/lib/deal-reminders";
import { updateMeetingReminderLog } from "@/lib/meeting-reminders";
import { clientNotificationReference, loadClientNotifications } from "@/lib/notifications";
import { applyLeadReactivation, loadPreviewDeals, loadReactivationEvents, previewRepName, reactivationReps } from "@/lib/reactivation";
import {
  ACTIVITY_SOURCES,
  createActivityEvent,
  sortActivityEventsChronologically,
  type ActivityEvent,
  type ActivitySource,
} from "@/lib/activity-log.mjs";
import styles from "./client-activity.module.css";
import layout from "./client-activity-overrides.module.css";

type ActivityClient = FoundationProfile & { preferredName?: string; stage?: string; leadStatus?: string; submission?: { path: string }; dealIds?: string[] };
const salesStages = ["Lead Created", "Nurture", "Rejected", "Approved", "Deal", "Deal Lost", "Sale Submitted"] as const;
const emptyFilters = { query: "", source: "All" as "All" | ActivitySource, person: "All", month: "", year: "" };

function repActivityClients(profiles: ActivityClient[], rep: string) {
  const workspace = loadRepWorkspace();
  const reactivations = loadReactivationEvents();
  const deals = loadPreviewDeals(loadQualifiedLeads(), reactivations);
  return loadCreatedRepLeads().flatMap(original => {
    const lead = applyLeadReactivation({ ...original, ...workspace[original.id] }, reactivations);
    const clientDeals = deals.filter(deal => deal.leadId === lead.id);
    const ownedDeals = clientDeals.filter(deal => deal.rep === rep);
    if (clientDeals.length ? !ownedDeals.length : lead.leadOwner !== rep) return [];
    const profile = profiles.find(item => item.leadId === lead.id);
    return [{
      clientId: profile?.clientId ?? clientIdForLead(lead.id),
      leadId: lead.id,
      address: "",
      preferredName: profile?.preferredName || lead.clientName,
      dealIds: ownedDeals.map(deal => deal.id),
    }];
  }).sort((a, b) => a.preferredName.localeCompare(b.preferredName));
}

function loadClientEvents(profile: ActivityClient, rep?: string) {
  const revisions = readClientProfileHistory(profile.clientId).flatMap(revision => {
    const responsible = activityResponsible(revision.actor);
    if (!responsible) return [];
    if (rep) return [createActivityEvent({
      clientId: profile.clientId, eventId: revision.id, occurredAt: revision.at, person: responsible,
      source: "Change Field", whatHappened: ("submission" in revision.profile && revision.profile.submission) && !(revision.previous && "submission" in revision.previous && revision.previous.submission) ? "Sale submitted" : "Client profile saved",
    })];
    const changes = revision.changes.map((change, index) => createActivityEvent({
      clientId: profile.clientId,
      eventId: revision.id + "-" + index,
      occurredAt: revision.at,
      person: responsible,
      source: "Change Field",
      whatHappened: change.label + " updated",
      previousValue: change.current || "Not recorded",
      newValue: change.proposed || "Not recorded",
      sourceReference: revision.id,
    }));
    return changes.length ? changes : [createActivityEvent({
      clientId: profile.clientId, eventId: revision.id, occurredAt: revision.at,
      person: responsible, source: "System", whatHappened: "Client profile recorded",
    })];
  });
  const work = profile.leadId ? attributedLeadWorkEntries(loadLeadWorkEntries().filter(entry => entry.leadId === profile.leadId)).filter(entry => !rep || (entry.actor !== "Management" || entry.kind === "Created"))
    .filter(entry => !rep || !entry.detail.startsWith("Rep reason submitted for management review:"))
    .map(entry => ({
    ...createActivityEvent({
    clientId: profile.clientId, eventId: entry.id, occurredAt: entry.createdAt,
    person: entry.actor,
    source: entry.contactMethod ?? (entry.actor === "System" && entry.kind === "Missed Deadline" ? "Notification"
      : entry.kind === "Meeting" ? "Calendar" : entry.kind === "Call" ? "Call"
      : entry.kind === "Status" || entry.kind === "Lead Details" || entry.kind === "Follow-up" ? "Change Field" : "System"),
    whatHappened: entry.detail.slice(0, 500), sourceReference: entry.leadId,
    direction: entry.kind === "Call" && entry.contactMethod !== "Call" ? "Outbound" : undefined,
    integrityStatus: "Pending Match",
    }), whatHappened: entry.detail,
  })) : [];
  const dealIds = profile.dealIds ?? [];
  const deals = rep && dealIds.length ? reactivationReps.flatMap(({ shortName }) => dealWork(shortName))
    .filter(item => dealIds.includes(item.dealId) && item.type !== "Private Rep Note" && item.actor !== "Management")
    .flatMap(item => {
      const actor = activityResponsible(item.actor);
      const detail = item.note || item.activity || item.action;
      if (!actor || !detail?.trim()) return [];
      return [{
        ...createActivityEvent({
          eventId: item.id, clientId: profile.clientId, occurredAt: item.created, person: actor,
          source: item.calendar || item.reminder ? "Calendar" : "Change Field",
          whatHappened: detail.slice(0, 500),
        }), whatHappened: detail,
      }];
    }) : [];
  const notices = rep ? new Map([
    ...loadClientNotifications(rep).map(item => [item.id, item] as const),
    ...updateMeetingReminderLog(rep, [], Date.now()).posted.map(item => [item.id, { ...item, at: item.postedAt ?? item.at }] as const),
  ]) : undefined;
  const reminders = [...(notices?.values() ?? [])].flatMap(item => {
    const reference = clientNotificationReference(item.href);
    if (!reference || (reference.leadId ? reference.leadId !== profile.leadId : !dealIds.includes(reference.dealId ?? ""))) return [];
    if (item.id.startsWith("missed:") && work.some(event => event.source === "Notification" && event.occurredAt === new Date(item.at).toISOString())) return [];
    return [createActivityEvent({
      eventId: item.id.slice(-100), clientId: profile.clientId, occurredAt: item.at, person: "System",
      source: "Notification", whatHappened: (item.title + " · " + item.message).slice(0, 500),
    })];
  });
  return sortActivityEventsChronologically([...revisions, ...work, ...deals, ...reminders]).reverse();
}

const sourceSymbols: Record<ActivitySource, string> = {
  Call: "☎",
  SMS: "S",
  "Change Field": "↺",
  WhatsApp: "W",
  Email: "✉",
  Calendar: "□",
  Document: "▤",
  Notification: "!",
  System: "◆",
};

function formatDateTime(value: string) {
  return crmDateFormatter({
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "Australia/Sydney",
  }).format(new Date(value));
}

type ActivityFilters = typeof emptyFilters;

function matchesFilters(event: ActivityEvent, { query, source, person, month, year }: ActivityFilters) {
  const needle = query.trim().toLocaleLowerCase();
  return fitsRegisterPeriod(event.occurredAt, month, year) && (source === "All" || event.source === source) &&
    (person === "All" || event.person === person) &&
    (!needle ||
      event.whatHappened.toLocaleLowerCase().includes(needle) ||
      event.eventId.toLocaleLowerCase().includes(needle) ||
      event.sourceReference?.toLocaleLowerCase().includes(needle));
}

export default function ClientActivityPage() {
  const { open: admitSelection, cancel: cancelSelection } = useReviewAdmission();
  const [rep, setRep] = useState<string | null>();
  const [activityView, setActivityView] = useState<"human" | "system">("human");
  const [clients, setClients] = useState<ActivityClient[]>([]);
  const [selectedClient, setSelectedClient] = useState<ActivityClient>();
  const [events, setEvents] = useState<ActivityEvent[]>([]);
  const [draft, setDraft] = useState(emptyFilters);
  const [filters, setFilters] = useState(emptyFilters);
  const [selectedEventId, setSelectedEventId] = useState("");
  const [detailAdmitted, setDetailAdmitted] = useState(!hostedReview);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const account = params.get("view") === "rep" ? previewRepName(params.get("rep")) : null;
    setRep(account);
    setActivityView(params.get("activity") === "system" ? "system" : "human");
    const profiles = readSavedProfiles<ActivityClient>();
    const available = account ? repActivityClients(profiles, account) : profiles;
    setClients(available);
    const clientId = params.get("clientId");
    const leadId = params.get("leadId");
    const dealId = params.get("dealId");
    const initial = available.find(client => client.clientId === clientId || (leadId && client.leadId === leadId) || (dealId && client.dealIds?.includes(dealId)));
    if (initial) {
      setSelectedClient(initial);
      setEvents(loadClientEvents(initial, account ?? undefined));
    }
  }, []);

  const filteredEvents = useMemo(() => events.filter(event => (!rep || (event.person === "System") === (activityView === "system")) && matchesFilters(event, filters)), [events, filters, rep, activityView]);
  const explicitlySelected = filteredEvents.find(event => event.eventId === selectedEventId);
  const selectedEvent = hostedReview ? detailAdmitted ? explicitlySelected : null : explicitlySelected ?? filteredEvents.at(0);
  const people = [...new Set(events.map(event => event.person))].sort();
  const furthestStage = selectedClient?.submission?.path ? "Sale Submitted" : selectedClient?.stage === "Deal" || selectedClient?.stage === "Sale" ? "Deal" : selectedClient?.leadStatus === "Approved" || selectedClient?.leadStatus === "Qualified" ? "Approved" : selectedClient?.leadStatus === "Nurture" ? "Nurture" : selectedClient?.leadStatus === "Rejected" ? "Rejected" : selectedClient ? "Lead Created" : undefined;
  const reachedStages = new Set([...(selectedClient ? ["Lead Created"] : []), furthestStage]);
  function applyFilters(next: ActivityFilters) {
    cancelSelection();
    setFilters(next);
    setSelectedEventId("");
    setDetailAdmitted(!hostedReview);
  }

  if (rep === undefined) return null;

  return (
    <main className={styles.page}>
      <aside className={styles.sidebar}>
        <Link href={rep ? "/rep-dashboard?rep=" + encodeURIComponent(rep) : "/lead-management"} className={styles.logo} aria-label="Yello Energy home">
          <Image src="/yello-energy-group-logo.jpg" alt="Yello Energy Group" width={529} height={139} priority />
        </Link>
        <CrmSidebarNav active={rep && activityView === "system" ? "system-log" : "activity"} activeClass={styles.active} view={rep ? "rep" : "management"} previewRep={rep ?? undefined} />
        {!rep && <section className={styles.accessBoundary}>
          <b>MANAGEMENT VIEW</b>
          <span>The full audit timeline is not available in the rep workspace.</span>
        </section>}
      </aside>

      <section className={styles.workspace}>
        <header data-crm-hero className={`crm-workspace-hero ${styles.hero}`}>
          <div>
            <span>CLIENT ACTIVITY LOG</span>
            <h1>{selectedClient?.preferredName || (rep && activityView === "system" ? "System Log" : "Client Activity Log")}</h1>
            <p>{rep ? "Read-only history for your assigned clients." : "Every client transaction, preserved in one chronological timeline."}</p>
          </div>
          <div className={styles.identifiers}>
            {selectedClient && <><b>{selectedClient.clientId}</b>{selectedClient.leadId && <b>{selectedClient.leadId}</b>}</>}
          </div>
        </header>


        {!rep && <section className={layout.stagePanel} aria-label="Client sales stage progress">
          <div className={layout.stageHeading}>
            <div><span>CLIENT JOURNEY</span><strong>Furthest stage reached</strong></div>
            <b>{furthestStage ?? "Select a client"}</b>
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
        </section>}

        <form className={`crm-period-search ${styles.controls}`} aria-label="Activity filters" onSubmit={event => { event.preventDefault(); applyFilters(draft); }}>
          <label><span>Client Name</span><select value={selectedClient?.clientId ?? ""} onChange={event => {
            const client = clients.find(item => item.clientId === event.target.value);
            applyFilters(draft);
            setSelectedClient(client);
            setEvents(client ? loadClientEvents(client, rep ?? undefined) : []);
          }}>
            <option value="">Select a client</option>
            {clients.map(client => <option key={client.clientId} value={client.clientId}>{client.preferredName || client.clientId}</option>)}
          </select></label>
          <label className={styles.search}>
            <span>Search activity</span>
            <input className={layout.filterControl} value={draft.query} onChange={event => setDraft({ ...draft, query: event.target.value })} placeholder="Search what happened or reference" />
          </label>
          <label>
            <span>Source</span>
            <select className={layout.filterControl} value={draft.source} onChange={event => setDraft({ ...draft, source: event.target.value as ActivityFilters["source"] })}>
              <option>All</option>
              {ACTIVITY_SOURCES.map((item) => <option key={item}>{item}</option>)}
            </select>
          </label>
          <label>
            <span>Responsible</span>
            <select className={layout.filterControl} value={draft.person} onChange={event => setDraft({ ...draft, person: event.target.value })}>
              <option>All</option>{people.map(item => <option key={item}>{item}</option>)}
            </select>
          </label>
          <RegisterPeriodSelects month={draft.month} year={draft.year} onMonth={month => setDraft({ ...draft, month })} onYear={year => setDraft({ ...draft, year })} dates={events.map(event => event.occurredAt)} />
          <div className={styles.orderNote}><span>Newest to oldest</span></div>
          <button type="submit">Submit</button>
          <button type="button" onClick={() => { setDraft(emptyFilters); applyFilters(emptyFilters); }}>Clear</button>
        </form>

        {rep && <div className={styles.activityViews} role="group" aria-label="Activity type">
          <button type="button" aria-pressed={activityView === "human"} onClick={() => setActivityView("human")}>Human Activity</button>
          <button type="button" aria-pressed={activityView === "system"} onClick={() => setActivityView("system")}>System Activity</button>
        </div>}
        <section className={`${styles.contentGrid} ${layout.fullWidthGrid}`}>
          {!rep && <aside className={`${styles.evidencePanel} ${layout.evidenceTop}`} aria-live="polite">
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
          </aside>}

          <div className={styles.timelinePanel}>
            <header>
              <div><span>PERMANENT CLIENT RECORD</span><h2>Activity Timeline</h2></div>
              <b>{filteredEvents.length} EVENTS</b>
            </header>
            <div className={styles.columnHead} aria-hidden="true">
              <span>{"Date & Time"}</span><span>Responsible</span><span>Source</span><span>What Happened</span>
            </div>
            <ol className={styles.timeline}>
              {rep ? filteredEvents.map(event => <li key={event.eventId} className={styles.repTimelineRow}>
                <time dateTime={event.occurredAt}>{formatDateTime(event.occurredAt)}</time>
                <strong>{event.person}</strong><span className={styles.sourceBadge}>{event.source}</span>
                <span className={styles.summary}>{event.whatHappened}</span>
              </li>) : filteredEvents.map((event) => (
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
