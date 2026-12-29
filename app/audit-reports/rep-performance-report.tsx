"use client";

import { useEffect, useState } from "react";
import { CrmScrollArea } from "@/components/crm-scroll-area";
import { RegisterPeriodSelects } from "@/components/register-period-selects";
import Link from "@/components/review-link";
import { fitsRegisterPeriod } from "@/lib/register-period";
import { applyLeadReactivation, loadReactivationEvents } from "@/lib/reactivation";
import { loadCreatedRepLeads, loadRepWorkspace, recordedLeadCalls, type MissedContactReview } from "@/lib/leads/rep-workspace-storage";
import { syncMissedLeadContacts } from "@/lib/leads/missed-contact";
import type { LeadSummary } from "@/lib/leads/lead-management";
import { buildLeadWorkQueue, getLeadSourceType, leadRelationships } from "@/lib/leads/lead-management";
import styles from "./audit-reports.module.css";

const allPeriods = { month: "", year: "", rep: "" };

export function RepPerformanceReport() {
  const [leads, setLeads] = useState<LeadSummary[]>([]);
  const [reviews, setReviews] = useState<MissedContactReview[]>([]);
  const [now, setNow] = useState(() => new Date());
  const [draft, setDraft] = useState(allPeriods);
  const [period, setPeriod] = useState(allPeriods);

  useEffect(() => {
    function refresh() {
      const workspace = loadRepWorkspace();
      const events = loadReactivationEvents();
      const current = new Date();
      const records = loadCreatedRepLeads().map((lead) => applyLeadReactivation({ ...lead, ...workspace[lead.id] }, events));
      setLeads(records);
      setReviews(syncMissedLeadContacts(records, current).reviews);
      setNow(current);
    }
    refresh();
    const timer = window.setInterval(refresh, 60_000);
    window.addEventListener("storage", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("storage", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, []);

  const reps = [...new Set([
    ...leads.map(({ leadOwner }) => leadOwner),
    ...reviews.flatMap(({ leadOwner }) => leadOwner ? [leadOwner] : []),
  ])].filter(Boolean).sort((left, right) => left.localeCompare(right));
  const overdue = buildLeadWorkQueue(leads, now, recordedLeadCalls()).filter((entry) => entry.section === "Overdue");
  const overdueInPeriod = overdue.filter(({ at }) => fitsRegisterPeriod(at, period.month, period.year));
  const missedInPeriod = reviews.filter(({ dueAt }) => fitsRegisterPeriod(dueAt, period.month, period.year));
  const leadsInPeriod = leads.filter(lead => fitsRegisterPeriod(lead.leadCreationDate, period.month, period.year));
  const rows = reps.filter((rep) => !period.rep || period.rep === rep).map((rep) => {
    const missed = missedInPeriod.filter(({ leadOwner }) => leadOwner === rep);
    const acquisition = leadsInPeriod.filter(lead => lead.leadOwner === rep).map(lead => getLeadSourceType(lead.leadSource, lead.leadRelationship));
    return {
      rep,
      leadTypeCounts: leadRelationships.map(type => acquisition.filter(channel => channel === type).length),
      overdue: overdueInPeriod.filter(({ lead }) => lead.leadOwner === rep).length,
      missed: missed.length,
      late: missed.filter(({ lateContactAt }) => lateContactAt).length,
      pending: missed.filter(({ status }) => status === "Reason needed").length,
      forReview: missed.filter(({ status }) => status === "Pending management review").length,
    };
  });

  return <section className={styles.reportDraft} id="rep-performance" aria-labelledby="rep-performance-heading">
    <header className={styles.performanceHeading}>
      <h2 id="rep-performance-heading">Rep Performance</h2>
      <Link href="/lead-management#missed-contact-reviews">Review missed contacts</Link>
    </header>
    <form className="crm-period-search" aria-label="Search rep performance" onSubmit={(event) => { event.preventDefault(); setPeriod(draft); }}>
      <label><span>Sales Rep</span><select value={draft.rep} onChange={(event) => setDraft({ ...draft, rep: event.target.value })}>
        <option value="">All Reps</option>
        {reps.map((rep) => <option key={rep}>{rep}</option>)}
      </select></label>
      <RegisterPeriodSelects month={draft.month} year={draft.year} onMonth={(month) => setDraft({ ...draft, month })} onYear={(year) => setDraft({ ...draft, year })} dates={[...leads.map(({ leadCreationDate }) => leadCreationDate), ...overdue.map(({ at }) => at), ...reviews.map(({ dueAt }) => dueAt)]} />
      <button type="submit">Submit</button>
      <button type="button" onClick={() => { setDraft(allPeriods); setPeriod(allPeriods); }}>Clear</button>
    </form>
    <p>Total Classified Leads <strong>{rows.reduce((total, row) => total + row.leadTypeCounts.reduce((sum, count) => sum + count, 0), 0)}</strong></p>
    <dl className={styles.acquisitionTotals} aria-label="Lead acquisition totals">
      {leadRelationships.map((type, index) => <div key={type}><dt>{type} Leads</dt><dd>{rows.reduce((total, row) => total + row.leadTypeCounts[index], 0)}</dd></div>)}
    </dl>
    <CrmScrollArea className={styles.performanceRegister} aria-label="Rep performance register">
      <table className="crm-front-register">
        <thead><tr><th scope="col">Sales Rep</th>{leadRelationships.map(type => <th key={type} scope="col">{type} Leads</th>)}<th scope="col">Overdue Actions</th><th scope="col">Missed Notifications</th><th scope="col">Late Contacts</th><th scope="col">Pending Notifications</th><th scope="col">Pending Management Review</th></tr></thead>
        <tbody>{rows.map(({ rep, leadTypeCounts, overdue, missed, late, pending, forReview }) => <tr key={rep}>
          <th scope="row">{rep}</th>{leadRelationships.map((type, index) => <td key={type}>{leadTypeCounts[index]}</td>)}<td>{overdue}</td><td>{missed}</td><td>{late}</td><td>{pending}</td><td>{forReview}</td>
        </tr>)}
        {!rows.length && <tr><td colSpan={6 + leadRelationships.length}>No reps match these filters.</td></tr>}</tbody>
      </table>
    </CrmScrollArea>
  </section>;
}
