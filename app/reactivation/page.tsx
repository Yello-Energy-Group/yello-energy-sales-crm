"use client";

import { crmDateFormatter } from "@/lib/crm-date.mjs";
import { ClientRegisterBack } from "@/components/client-register-back";

import { CrmScrollArea } from "@/components/crm-scroll-area";
import { RegisterPeriodSelects } from "@/components/register-period-selects";
import { sydneyContactTime } from "@/lib/leads/lead-management";
import { fitsRegisterPeriod } from "@/lib/register-period";
import Image from "next/image";
import Link from "@/components/review-link";
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { CrmSidebarNav } from "@/components/crm-sidebar-nav";
import { useReviewAdmission } from "@/lib/hosting/browser-admission";
import { hostedReview } from "@/lib/hosting/profile";
import { loadCreatedRepLeads, loadQualifiedLeads, loadRepWorkspace } from "@/lib/leads/rep-workspace-storage";
import {
  allocateForReactivation, applyLeadReactivation, loadPreviewDeals, loadReactivationEvents,
  reactivationAction, reactivationReps, type ReactivationEvent, type ReactivationRecord,
} from "@/lib/reactivation";
import layout from "@/app/deals/deals.module.css";
import styles from "./reactivation.module.css";

const dateTime = crmDateFormatter({
  dateStyle: "medium", timeStyle: "short", timeZone: "Australia/Sydney",
});

function readRecords(events: ReactivationEvent[]): ReactivationRecord[] {
  const workspace = loadRepWorkspace();
  const leads = loadCreatedRepLeads().map((lead): ReactivationRecord => {
    const current = applyLeadReactivation({ ...lead, ...workspace[lead.id] }, events);
    return { kind: "Lead", leadNumber: current.leadNumber, id: current.id, client: current.clientName, owner: current.leadOwner, stage: current.leadStatus, createdAt: current.leadCreationDate };
  });
  const deals = loadPreviewDeals(loadQualifiedLeads(), events).map((deal): ReactivationRecord => ({
    kind: "Deal", id: deal.id, client: deal.client, owner: deal.rep, stage: deal.stage, createdAt: deal.createdAt,
  }));
  return [...leads, ...deals];
}

const recordKey = (record: ReactivationRecord) => `${record.kind}:${record.id}`;

function repHref(event: ReactivationEvent) {
  const query = new URLSearchParams({ rep: event.assignedTo, [event.record.kind === "Lead" ? "leadId" : "dealId"]: event.resultId });
  return `/${event.record.kind === "Lead" ? "rep-leads" : "deals"}?${query}`;
}

type ReactivationFilters = { kind: string; status: string; owner: string; query: string; month: string; year: string };
const emptyFilters: ReactivationFilters = { kind: "All", status: "All", owner: "All", query: "", month: "", year: "" };
type AssignmentReview = { record: ReactivationRecord; filters: ReactivationFilters; followUpId?: string };

function matchesFilters(record: ReactivationRecord, { kind, status, owner, query, month, year }: ReactivationFilters) {
  return fitsRegisterPeriod(record.createdAt, month, year) && (kind === "All" || record.kind === kind) &&
    (status === "All" || record.stage === status) &&
    (owner === "All" || record.owner === owner) &&
    (record.client + " " + (record.leadNumber ?? record.id)).toLowerCase().includes(query.trim().toLowerCase());
}

function linkedFollowUp(record: ReactivationRecord, events: ReactivationEvent[]) {
  if (reactivationAction(record) !== "New Deal") return;
  return events.find((event) => event.record.kind === "Deal" && event.record.id === record.id &&
    event.action === "New Deal")?.resultId;
}

function assignmentStillCurrent(review: AssignmentReview, records: ReactivationRecord[], events: ReactivationEvent[]) {
  const { record, filters, followUpId } = review;
  const current = records.find((candidate) => recordKey(candidate) === recordKey(record));
  return current && matchesFilters(current, filters) && current.client === record.client &&
    current.owner === record.owner && current.stage === record.stage && linkedFollowUp(current, events) === followUpId;
}

export default function ReactivationPage() {
  const { open: admitSelection, cancel: cancelSelection } = useReviewAdmission();
  const [records, setRecords] = useState<ReactivationRecord[]>([]);
  const [events, setEvents] = useState<ReactivationEvent[]>([]);
  const [kind, setKind] = useState("All");
  const [status, setStatus] = useState("All");
  const [owner, setOwner] = useState("All");
  const [query, setQuery] = useState("");
  const [period, setPeriod] = useState({ month: "", year: "" });
  const [draft, setDraft] = useState(emptyFilters);
  const [selection, setSelection] = useState("");
  const [registerReturn, setRegisterReturn] = useState<string | null>(null);
  const [detailAdmitted, setDetailAdmitted] = useState(true);
  const pendingReview = useRef<AssignmentReview | undefined>(undefined);
  const [rep, setRep] = useState("");
  const [note, setNote] = useState("");
  const [contactDue, setContactDue] = useState("");
  const [contactDateOnly, setContactDateOnly] = useState(false);
  const [error, setError] = useState("");
  const [lastSaved, setLastSaved] = useState<ReactivationEvent>();

  useEffect(() => {
    const refresh = () => {
      const current = loadReactivationEvents();
      const nextRecords = readRecords(current);
      const pending = pendingReview.current;
      if (hostedReview && pending && !assignmentStillCurrent(pending, nextRecords, current)) {
        cancelSelection();
        pendingReview.current = undefined;
      }
      setRecords(nextRecords);
      setEvents(current);
    };
    refresh();
    const locationParams = new URLSearchParams(window.location.search);
    const leadId = locationParams.get("leadId");
    setRegisterReturn(locationParams.get("registerReturn"));
    if (leadId) { setQuery(leadId); setDraft({ ...emptyFilters, query: leadId }); setSelection(`Lead:${leadId}`); }
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }, []);

  const typeRecords = records.filter((record) => draft.kind === "All" || record.kind === draft.kind);
  const stages = [...new Set(typeRecords.map((record) => record.stage))].sort();
  const owners = [...new Set(records.map((record) => record.owner).filter(Boolean))].sort();
  const filters = { kind, status, owner, query, ...period };
  const visible = records.filter((record) => matchesFilters(record, filters));
  const visibleSelection = visible.find((record) => recordKey(record) === selection);
  const selected = hostedReview && !detailAdmitted ? undefined : visibleSelection;

  // A browser storage refresh can hide an admitted assignment without a filter edit.
  useLayoutEffect(() => {
    if (hostedReview && selection && detailAdmitted && !visibleSelection) setDetailAdmitted(false);
  }, [detailAdmitted, selection, visibleSelection]);

  const action = selected && reactivationAction(selected);
  const existingFollowUp = selected && linkedFollowUp(selected, events);

  function openAssignment(record: ReactivationRecord, onAdmitted: () => void, requestedFilters = filters) {
    const request = { record, filters: requestedFilters, followUpId: linkedFollowUp(record, events) };
    pendingReview.current = request;
    void admitSelection(() => {
      if (hostedReview) {
        // Storage can change before this tab receives or renders its refresh event.
        const current = loadReactivationEvents();
        if (!assignmentStillCurrent(request, readRecords(current), current)) return;
      }
      onAdmitted();
    }).finally(() => {
      if (pendingReview.current === request) pendingReview.current = undefined;
    });
  }

  function updateFilters(changes: Partial<ReactivationFilters>) {
    cancelSelection();
    pendingReview.current = undefined;
    const next = { ...filters, ...changes };
    setKind(next.kind);
    setStatus(next.status);
    setOwner(next.owner);
    setQuery(next.query);
    setPeriod({ month: next.month, year: next.year });
    if (!hostedReview) return;

    const nextSelection = records.find(
      (record) => recordKey(record) === selection && matchesFilters(record, next),
    );
    if (!nextSelection) setDetailAdmitted(false);
    else if (!detailAdmitted) openAssignment(nextSelection, () => setDetailAdmitted(true), next);
  }

  function selectRecord(record: ReactivationRecord) {
    openAssignment(record, () => {
      setSelection(recordKey(record));
      setDetailAdmitted(true);
      setRep("");
      setNote("");
      setContactDue("");
      setContactDateOnly(false);
      setError("");
      setLastSaved(undefined);
    });
  }

  async function assign(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    try {
      const history = loadReactivationEvents();
      const current = readRecords(history).find((record) => recordKey(record) === selection);
      if (!current || current.owner !== selected.owner || current.stage !== selected.stage) {
        setRecords(readRecords(history));
        setEvents(history);
        setError("This record changed. Check the current owner and stage before assigning.");
        return;
      }
      const timed = contactDue && !contactDateOnly ? sydneyContactTime(contactDue) : undefined;
      if (timed !== undefined && !Number.isFinite(timed)) throw new Error("Enter a valid Sydney contact time.");
      const due = timed === undefined ? contactDue || undefined : new Date(timed).toISOString();
      const saved = await allocateForReactivation(current, rep, note, due);
      const updated = loadReactivationEvents();
      setRecords(readRecords(updated));
      setEvents(updated);
      setLastSaved(saved);
      setSelection("");
      setError("");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not save the assignment.");
    }
  }

  return (
    <main className={layout.app}>
      <aside className={layout.sidebar}>
        <div className={layout.logo}><Image src="/yello-energy-group-logo.jpg" alt="Yello Energy Group" width={529} height={139} priority /></div>
        <CrmSidebarNav active="reactivation" view="management" />
      </aside>
      <section className={styles.workspace}>
        <ClientRegisterBack token={registerReturn} />
        <header className={styles.header}>
          <div><h1>Reactivation</h1><p>Find an old lead or deal and give it to a rep to follow up.</p></div>

        </header>
        {lastSaved && <p className={styles.saved} role="status">Assigned {lastSaved.leadNumber ?? lastSaved.resultId} to {lastSaved.assignedTo}. <Link href={repHref(lastSaved)}>Open in {lastSaved.assignedTo}’s rep view →</Link></p>}
        <div className={styles.grid}>
          <section className={styles.panel} aria-labelledby="records-heading">
            <h2 id="records-heading">Leads and deals</h2>
            <form className="crm-period-search" aria-label="Search reactivation records" onSubmit={event => { event.preventDefault(); updateFilters(draft); }}>
              <label><span>Search</span><input type="search" placeholder="Client Name or reference" value={draft.query} onChange={event => setDraft({ ...draft, query: event.target.value })} /></label>
              <label><span>Record Type</span><select value={draft.kind} onChange={event => setDraft({ ...draft, kind: event.target.value, status: "All" })}><option value="All">All records</option><option value="Lead">Leads</option><option value="Deal">Deals</option></select></label>
              <label><span>Stage</span><select value={draft.status} onChange={event => setDraft({ ...draft, status: event.target.value })}><option value="All">All stages</option>{stages.map(stage => <option key={stage}>{stage}</option>)}</select></label>
              <label><span>Rep Name</span><select value={draft.owner} onChange={event => setDraft({ ...draft, owner: event.target.value })}><option value="All">All reps</option>{owners.map(name => <option key={name}>{name}</option>)}</select></label>
              <RegisterPeriodSelects month={draft.month} year={draft.year} onMonth={month => setDraft({ ...draft, month })} onYear={year => setDraft({ ...draft, year })} dates={records.map(record => record.createdAt)} />
              <button type="submit">Submit</button><button type="button" onClick={() => { setDraft(emptyFilters); updateFilters(emptyFilters); }}>Clear</button>
            </form>
            <CrmScrollArea className={styles.scroll} aria-label="Reactivation register">
              <table className="crm-front-register">
                <thead><tr><th scope="col">Client Name</th><th scope="col">Type</th><th scope="col">Stage</th><th scope="col">Rep Name</th></tr></thead>
                <tbody>{visible.map((record) => (
                  <tr key={recordKey(record)} className={selection === recordKey(record) ? styles.selected : undefined}>
                    <td><button type="button" className="crm-record-name" onClick={() => selectRecord(record)}>{record.client}</button><small>{record.leadNumber ?? record.id}</small></td><td>{record.kind}</td><td>{record.stage}</td><td>{record.owner || "Unassigned"}</td>
                  </tr>
                ))}
                {!visible.length && <tr><td colSpan={4}>No matching records.</td></tr>}</tbody>
              </table>
            </CrmScrollArea>
            <p className={styles.count}>{visible.length} {visible.length === 1 ? "record" : "records"}</p>
          </section>
          <section className={styles.panel} aria-labelledby="assignment-heading">
            <h2 id="assignment-heading">Assign to a rep</h2>
            {selected ? (
              <>
                <p className={styles.client}><strong>{selected.client}</strong><small>{selected.leadNumber ?? selected.id} · {selected.stage} · {selected.owner || "Unassigned"}</small></p>
                {existingFollowUp ? <p>Follow-up deal {existingFollowUp} already exists. Select it from the list to assign it again.</p> : (
                  <form className={styles.form} onSubmit={assign}>
                    <p>{action === "New Deal" ? "Create a linked follow-up deal and keep the original sale closed." : action === "Reopen" ? "Reopen this record and keep its previous notes and outcome in history." : "Keep the current stage and change who owns the record."}</p>
                    <label>Assign to<select required value={rep} onChange={(event) => setRep(event.target.value)}><option value="">Select a rep</option>{reactivationReps.filter((person) => action !== "Reassign" || person.shortName !== selected.owner).map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}</select></label>
                    {selected.kind === "Lead" && <>
                      <label>Contact due (optional)<input type={contactDateOnly ? "date" : "datetime-local"} value={contactDue} onChange={(event) => setContactDue(event.target.value)} /></label>
                      <label><span>Date only · by 8:00 pm Sydney time</span><input type="checkbox" checked={contactDateOnly} onChange={(event) => { setContactDateOnly(event.target.checked); setContactDue(event.target.checked ? contactDue.slice(0, 10) : ""); }} /></label>
                    </>}
                    <label>Handover note<textarea required maxLength={500} rows={4} value={note} onChange={(event) => setNote(event.target.value)} placeholder="Why should the rep follow up?" /></label>
                    <button className={styles.primary} type="submit" disabled={!rep || !note.trim()}>{action === "New Deal" ? "Create and assign deal" : action === "Reopen" ? "Reopen and assign" : "Reassign"}</button>
                  </form>
                )}
              </>
            ) : <p>Select a lead or deal to review it.</p>}
            {error && <p className={styles.error} role="alert">{error}</p>}
          </section>
        </div>
        <section className={styles.panel} aria-labelledby="history-heading">
          <h2 id="history-heading">Assignment history</h2>
          {!events.length ? <p>Assignments saved here will appear in this history.</p> : (
            <CrmScrollArea className={styles.scroll} aria-label="Reactivation register">
              <table className="crm-front-register">
                <thead><tr><th scope="col">Date</th><th scope="col">Record</th><th scope="col">Previous stage</th><th scope="col">Assignment</th><th scope="col">Handover note</th></tr></thead>
                <tbody>{events.map((event, index) => (
                  <tr key={`${event.at}:${event.resultId}:${index}`}>
                    <td>{dateTime.format(new Date(event.at))}</td>
                    <td><strong>{event.record.client}</strong><small>{event.leadNumber ?? event.record.leadNumber ?? event.record.id}</small></td>
                    <td>{event.record.stage}</td>
                    <td>{event.action} · {event.record.owner || "Unassigned"} → {event.assignedTo}<small>{event.resultId !== event.record.id && event.resultId}</small></td>
                    <td>{event.note}</td>
                  </tr>
                ))}</tbody>
              </table>
            </CrmScrollArea>
          )}
        </section>
      </section>
    </main>
  );
}
