"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { previewLeads } from "@/app/lead-management/page";
import { CrmSidebarNav } from "@/components/crm-sidebar-nav";
import { loadCreatedRepLeads, loadQualifiedLeads, loadRepWorkspace } from "@/lib/leads/rep-workspace-storage";
import {
  allocateForReactivation, applyLeadReactivation, loadPreviewDeals, loadReactivationEvents,
  reactivationAction, reactivationReps, type ReactivationEvent, type ReactivationRecord,
} from "@/lib/reactivation";
import layout from "@/app/deals/deals.module.css";
import styles from "./reactivation.module.css";

const dateTime = new Intl.DateTimeFormat("en-AU", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Australia/Sydney",
});

function readRecords(events: ReactivationEvent[]): ReactivationRecord[] {
  const workspace = loadRepWorkspace();
  const leads = [...previewLeads, ...loadCreatedRepLeads()].map((lead): ReactivationRecord => {
    const current = applyLeadReactivation({ ...lead, ...workspace[lead.id] }, events);
    return { kind: "Lead", id: current.id, client: current.clientName, owner: current.leadOwner, stage: current.leadStatus };
  });
  const deals = loadPreviewDeals(loadQualifiedLeads(), events).map((deal): ReactivationRecord => ({
    kind: "Deal", id: deal.id, client: deal.client, owner: deal.rep, stage: deal.stage,
  }));
  return [...leads, ...deals];
}

const recordKey = (record: ReactivationRecord) => `${record.kind}:${record.id}`;

function repHref(event: ReactivationEvent) {
  const query = new URLSearchParams({ rep: event.assignedTo, [event.record.kind === "Lead" ? "leadId" : "dealId"]: event.resultId });
  return `/${event.record.kind === "Lead" ? "rep-leads" : "deals"}?${query}`;
}

export default function ReactivationPage() {
  const [records, setRecords] = useState<ReactivationRecord[]>([]);
  const [events, setEvents] = useState<ReactivationEvent[]>([]);
  const [kind, setKind] = useState("All");
  const [status, setStatus] = useState("All");
  const [owner, setOwner] = useState("All");
  const [query, setQuery] = useState("");
  const [selection, setSelection] = useState("");
  const [rep, setRep] = useState("");
  const [note, setNote] = useState("");
  const [contactDue, setContactDue] = useState("");
  const [error, setError] = useState("");
  const [lastSaved, setLastSaved] = useState<ReactivationEvent>();

  useEffect(() => {
    const refresh = () => {
      const current = loadReactivationEvents();
      setRecords(readRecords(current));
      setEvents(current);
    };
    refresh();
    const leadId = new URLSearchParams(window.location.search).get("leadId");
    if (leadId) { setQuery(leadId); setSelection(`Lead:${leadId}`); }
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }, []);

  const typeRecords = records.filter((record) => kind === "All" || record.kind === kind);
  const stages = [...new Set(typeRecords.map((record) => record.stage))].sort();
  const owners = [...new Set(records.map((record) => record.owner).filter(Boolean))].sort();
  const visible = typeRecords.filter((record) =>
    (status === "All" || record.stage === status) &&
    (owner === "All" || record.owner === owner) &&
    `${record.client} ${record.id}`.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const selected = visible.find((record) => recordKey(record) === selection);
  const action = selected && reactivationAction(selected);
  const followUps = useMemo(() => new Map(events.filter((event) => event.action === "New Deal").map((event) => [event.record.id, event.resultId])), [events]);
  const existingFollowUp = selected && action === "New Deal" && followUps.get(selected.id);

  function selectRecord(record: ReactivationRecord) {
    setSelection(recordKey(record));
    setRep("");
    setNote("");
    setContactDue("");
    setError("");
    setLastSaved(undefined);
  }

  function assign(event: FormEvent<HTMLFormElement>) {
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
      const due = contactDue ? new Date(contactDue) : undefined;
      if (due && !Number.isFinite(due.getTime())) throw new Error("Enter a valid contact deadline.");
      const saved = allocateForReactivation(current, rep, note, due?.toISOString());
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
        <header className={styles.header}>
          <div><h1>Reactivation</h1><p>Find an old lead or deal and give it to a rep to follow up.</p></div>
          <span>Prototype · this browser</span>
        </header>
        {lastSaved && <p className={styles.saved} role="status">Assigned {lastSaved.resultId} to {lastSaved.assignedTo}. <Link href={repHref(lastSaved)}>Open in {lastSaved.assignedTo}’s rep view →</Link></p>}
        <div className={styles.grid}>
          <section className={styles.panel} aria-labelledby="records-heading">
            <h2 id="records-heading">Leads and deals</h2>
            <div className={styles.filters}>
              <label>Search<input placeholder="Client name or reference" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
              <label>Type<select value={kind} onChange={(event) => { setKind(event.target.value); setStatus("All"); }}><option value="All">All records</option><option value="Lead">Leads</option><option value="Deal">Deals</option></select></label>
              <label>Stage<select value={status} onChange={(event) => setStatus(event.target.value)}><option value="All">All stages</option>{stages.map((stage) => <option key={stage}>{stage}</option>)}</select></label>
              <label>Current rep<select value={owner} onChange={(event) => setOwner(event.target.value)}><option value="All">All reps</option>{owners.map((name) => <option key={name}>{name}</option>)}</select></label>
            </div>
            <div className={styles.scroll}>
              <table>
                <thead><tr><th scope="col">Client</th><th scope="col">Type</th><th scope="col">Stage</th><th scope="col">Current rep</th><th scope="col">Action</th></tr></thead>
                <tbody>{visible.map((record) => (
                  <tr key={recordKey(record)} className={selection === recordKey(record) ? styles.selected : undefined}>
                    <td><strong>{record.client}</strong><small>{record.id}</small></td><td>{record.kind}</td><td>{record.stage}</td><td>{record.owner || "Unassigned"}</td>
                    <td><button type="button" className={styles.review} aria-label={`Review ${record.client} ${record.id}`} onClick={() => selectRecord(record)}>Review</button></td>
                  </tr>
                ))}
                {!visible.length && <tr><td colSpan={5}>No matching records.</td></tr>}</tbody>
              </table>
            </div>
            <p className={styles.count}>{visible.length} {visible.length === 1 ? "record" : "records"}</p>
          </section>
          <section className={styles.panel} aria-labelledby="assignment-heading">
            <h2 id="assignment-heading">Assign to a rep</h2>
            {selected ? (
              <>
                <p className={styles.client}><strong>{selected.client}</strong><small>{selected.id} · {selected.stage} · {selected.owner || "Unassigned"}</small></p>
                {existingFollowUp ? <p>Follow-up deal {existingFollowUp} already exists. Select it from the list to assign it again.</p> : (
                  <form className={styles.form} onSubmit={assign}>
                    <p>{action === "New Deal" ? "Create a linked follow-up deal and keep the original sale closed." : action === "Reopen" ? "Reopen this record and keep its previous notes and outcome in history." : "Keep the current stage and change who owns the record."}</p>
                    <label>Assign to<select required value={rep} onChange={(event) => setRep(event.target.value)}><option value="">Select a rep</option>{reactivationReps.filter((person) => action !== "Reassign" || person.shortName !== selected.owner).map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}</select></label>
                    {selected.kind === "Lead" && <label>Contact due (optional)<input type="datetime-local" value={contactDue} onChange={(event) => setContactDue(event.target.value)} /></label>}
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
            <div className={styles.scroll}>
              <table>
                <thead><tr><th scope="col">Date</th><th scope="col">Record</th><th scope="col">Previous stage</th><th scope="col">Assignment</th><th scope="col">Handover note</th></tr></thead>
                <tbody>{events.map((event, index) => (
                  <tr key={`${event.at}:${event.resultId}:${index}`}>
                    <td>{dateTime.format(new Date(event.at))}</td>
                    <td><strong>{event.record.client}</strong><small>{event.record.id}</small></td>
                    <td>{event.record.stage}</td>
                    <td>{event.action} · {event.record.owner || "Unassigned"} → {event.assignedTo}<small>{event.resultId !== event.record.id && event.resultId}</small></td>
                    <td>{event.note}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </section>
      </section>
    </main>
  );
}
