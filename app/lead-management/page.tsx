"use client";

import { crmDateFormatter } from "@/lib/crm-date.mjs";
import { CrmScrollArea } from "@/components/crm-scroll-area";
import { RegisterPeriodSelects } from "@/components/register-period-selects";
import { annualLeadAllocations, allocationYear } from "@/lib/leads/rep-numbering";
import { fitsRegisterPeriod, registerMonths, sydneyRecordDate } from "@/lib/register-period";
import Image from "next/image";
import Link from "@/components/review-link";
import { applyLeadReactivation, loadReactivationEvents, type ReactivationEvent } from "@/lib/reactivation";
import { CrmSidebarNav } from "@/components/crm-sidebar-nav";
import { useEffect, useMemo, useRef, useState } from "react";
import { appendLeadWorkEntry, loadCreatedRepLeads, loadMissedContactReviews, loadRepWorkspace, MissedContactReview, StoredLeadWorkspace, saveMissedContactReviews } from "@/lib/leads/rep-workspace-storage";
import {
  getLeadActionFlag,
  getLeadSourceType,
  LEAD_TYPE_LABEL,
  isContactDateOnly,
  lateContactDelay,
  sydneyContactTime,
  leadStatusSummary,
  LeadSiteType,
  LeadSummary,
} from "@/lib/leads/lead-management";
import styles from "./lead-management.module.css";

const dateFormatter = crmDateFormatter({
  day: "2-digit",
  month: "short",
  year: "numeric",
});

const dateTimeFormatter = crmDateFormatter({
  day: "2-digit",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
});

function leadMonthLabel(lead: LeadSummary) {
  const month = sydneyRecordDate(lead.leadCreationDate).slice(5, 7);
  return registerMonths.find(option => option.value === month)?.label ?? "—";
}

function contactScheduleLabel(value: string) {
  const deadline = sydneyContactTime(isContactDateOnly(value) ? value + "T20:00" : value);
  return Number.isFinite(deadline) ? dateTimeFormatter.format(deadline) : value;
}



const teamRepSlots = ["Jack", "Jaya", "Alex", "Nathan", "Sam", "Vick", "Phillip", "Charisma", "New User", "New User"] as const;

function csvCell(value: string | number | undefined) {
  return `"${String(value ?? "").replaceAll('"', '""')}"`;
}

export default function LeadManagementPage() {
  const [missedReviews, setMissedReviews] = useState<MissedContactReview[]>([]);
  const [createdRepLeads, setCreatedRepLeads] = useState<LeadSummary[]>([]);
  const [repLeadWorkspace, setRepLeadWorkspace] = useState<Record<string, StoredLeadWorkspace>>({});
  const [reactivationEvents, setReactivationEvents] = useState<ReactivationEvent[]>([]);
  const [registerView, setRegisterView] = useState<LeadSiteType | "Total Leads">("Residential");

  useEffect(() => { setMissedReviews(loadMissedContactReviews()); setCreatedRepLeads(loadCreatedRepLeads()); setRepLeadWorkspace(loadRepWorkspace()); setReactivationEvents(loadReactivationEvents()); }, []);

  const markReviewComplete = (id: string) => {
    const target = loadMissedContactReviews().find((item) => item.id === id && item.reason.trim() && item.status !== "Reviewed");
    if (!target) return;
    const reviewedAt = new Date().toISOString();
    const updated = loadMissedContactReviews().map((item) => item.id === id && item.reason.trim() ? { ...item, status: "Reviewed" as const, reviewedAt, reviewedBy: "Management" } : item);
    saveMissedContactReviews(updated);
    setMissedReviews(updated);
    appendLeadWorkEntry({ id: crypto.randomUUID(), leadId: target.leadId, createdAt: reviewedAt, kind: "Missed Deadline", actor: "Management", detail: "Management reviewed the missed contact reason." });
  };
  const [query, setQuery] = useState("");
  const [draftQuery, setDraftQuery] = useState("");
  const [month, setMonth] = useState("");
  const [year, setYear] = useState("");
  const [draftMonth, setDraftMonth] = useState("");
  const [draftYear, setDraftYear] = useState("");
  const [draftRep, setDraftRep] = useState("All");
  const [repName, setRepName] = useState("All");
  const [draftDateFrom, setDraftDateFrom] = useState("");
  const [draftDateTo, setDraftDateTo] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const fromInputRef = useRef<HTMLInputElement>(null);
  const toInputRef = useRef<HTMLInputElement>(null);

  const repNames = useMemo(() => [...teamRepSlots.filter((name) => name !== "New User"), "Unassigned"], []);

  const periodLeads = useMemo(() => {
    return createdRepLeads
      .map((lead) => applyLeadReactivation({ ...lead, ...repLeadWorkspace[lead.id] }, reactivationEvents))
      .filter((lead) => {
        if (repName !== "All" && lead.leadOwner !== repName) return false;
        const created = sydneyRecordDate(lead.leadCreationDate);
        return fitsRegisterPeriod(lead.leadCreationDate, month, year) && (!dateFrom || created >= dateFrom) && (!dateTo || created <= dateTo);
      });
  }, [createdRepLeads, dateFrom, dateTo, reactivationEvents, repLeadWorkspace, repName, month, year]);

  const filteredLeads = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();

    return periodLeads.filter((lead) => {
      if (registerView !== "Total Leads" && lead.siteType !== registerView) return false;
      if (!normalizedQuery) return true;
      return [
        lead.leadNumber ?? lead.id,
        lead.clientName,
        lead.companyName,
        lead.leadOwner,
        lead.leadStatus,
        lead.leadType,
        lead.leadSource,
        getLeadSourceType(lead.leadSource, lead.leadRelationship),
        lead.contact,
        lead.email,
      ].some((value) => value?.toLowerCase().includes(normalizedQuery));
    });
  }, [periodLeads, query, registerView]);

  const summary = useMemo(() => leadStatusSummary(periodLeads), [periodLeads]);

  const actionFlags = useMemo(
    () => new Map(periodLeads.map((lead) => [lead.id, getLeadActionFlag(lead, new Date())])),
    [periodLeads],
  );
  const needsActionCount = useMemo(
    () => periodLeads.filter((lead) => actionFlags.get(lead.id)?.needsAction).length,
    [actionFlags, periodLeads],
  );

  const allocationSummary = useMemo(() => {
    const grouped = new Map<string, LeadSummary[]>();
    for (const lead of filteredLeads) grouped.set(lead.leadOwner, [...(grouped.get(lead.leadOwner) ?? []), lead]);
    return [...grouped.entries()]
      .map(([name, leads]) => ({
        name,
        count: leads.length,
        status: leadStatusSummary(leads),
        needsAction: leads.filter((lead) => actionFlags.get(lead.id)?.needsAction).length,
      }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [actionFlags, filteredLeads]);

  const reportYear = year || allocationYear(new Date().toISOString());
  const allocations = useMemo(() => annualLeadAllocations(createdRepLeads, reactivationEvents, reportYear), [createdRepLeads, reactivationEvents, reportYear]);
  const teamAllocationSummary = useMemo(() => {
    return teamRepSlots.map((name, index) => {
      const leads = name === "New User" ? [] : periodLeads.filter((lead) => lead.leadOwner === name);
      return {
        slotId: `${name}-${index}`,
        name,
        count: leads.length,
        status: leadStatusSummary(leads),
        needsAction: leads.filter((lead) => actionFlags.get(lead.id)?.needsAction).length,
      };
    });
  }, [actionFlags, periodLeads]);

  const resetFilters = () => {
    setQuery("");
    setDraftQuery("");
    setMonth("");
    setYear("");
    setDraftMonth("");
    setDraftYear("");
    setDraftRep("All");
    setRepName("All");
    setDraftDateFrom("");
    setDraftDateTo("");
    setDateFrom("");
    setDateTo("");
  };

  const adjustView = () => {
    setQuery(draftQuery);
    setMonth(draftMonth);
    setYear(draftYear);
    setRepName(draftRep);
    const nextFrom = fromInputRef.current?.value ?? draftDateFrom;
    const nextTo = toInputRef.current?.value ?? draftDateTo;
    setDraftDateFrom(nextFrom);
    setDraftDateTo(nextTo);
    setDateFrom(nextFrom);
    setDateTo(nextTo);
  };

  const generateReport = () => {
    if (registerView === "Total Leads") {
      const csv = [
        ["Rep Name", "Number of Leads", `Allocated in ${reportYear}`],
        ...Array.from(new Set([...allocationSummary.map(rep => rep.name), ...allocations.keys()]))
          .filter(name => repName === "All" || name === repName)
          .map(name => [name, allocationSummary.find(rep => rep.name === name)?.count ?? 0, allocations.get(name)?.size ?? 0]),
      ].map((row) => row.map(csvCell).join(",")).join("\n");
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = `total-leads-by-rep-${dateFrom || "all"}-to-${dateTo || "current"}.csv`;
      link.click();
      URL.revokeObjectURL(link.href);
      return;
    }

    const headers = [
      "Lead ID",
      "Client Name",
      "Lead Status",
      "Lead Owner",
      "Lead Source",
      LEAD_TYPE_LABEL,
      "Bill Amount",
      "Book Date - Time",
      "Lead Notes",
      "Lead Creation Date",
      "Last Activity",
      "Month",
      "Year",
    ];
    const rows = filteredLeads.map((lead) => [
      lead.leadNumber ?? lead.id,
      lead.clientName,
      lead.leadStatus,
      lead.leadOwner,
      lead.leadSource,
      getLeadSourceType(lead.leadSource, lead.leadRelationship) ?? "",
      lead.bookDateTime
        ? dateTimeFormatter.format(new Date(lead.bookDateTime))
        : lead.contactDueAt
          ? `Contact by ${contactScheduleLabel(lead.contactDueAt)}`
          : "Contact time required",
      lead.leadNotes,
      dateFormatter.format(new Date(lead.leadCreationDate)),
      lead.lastActivity,
      leadMonthLabel(lead),
      lead.year,
    ]);
    const csv = [headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `${registerView.toLowerCase()}-lead-report-${dateFrom || "all"}-to-${dateTo || "current"}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  return (
    <main className={styles.appShell}>
      <aside className={styles.sidebar}>
        <div className={styles.logoWrap}>
          <Image src="/yello-energy-group-logo.jpg" alt="Yello Energy Group" width={529} height={139} priority />
        </div>
        <CrmSidebarNav active="lead-management" activeClass={styles.active} view="management" />
        <section className={styles.supportCard}>
          <span>Keep Moving</span>
          <strong>Your next lead is clear.</strong>
          <p>Use the register to find the right record, then open the client when you need the detail.</p>
          <Link href="/lead-creation">Create a New Lead</Link>
        </section>
        <div className={styles.userCard}>
          <b>VM</b>
          <div><strong>Vick Management</strong><span>Management</span></div>
        </div>
      </aside>

      <section className={styles.workspace}>
        <div className={styles.content}>
          <div className={styles.breadcrumb}>Leads <b>›</b> Lead Management</div>

          <section data-crm-hero className={`crm-workspace-hero ${styles.hero}`}>
            <div>
              <span className={styles.kicker}>Company Lead View</span>
              <h1>Make the Next Move Count.</h1>
              <p>See the lead summary here. Open the Client Name only when you need the complete client, site, documents and activity record.</p>
            </div>
            <div className={styles.heroArt} aria-hidden="true">
              <Image src="/company-deals-peacock.png" alt="" fill sizes="260px" priority />
            </div>
          </section>

          <section className={styles.metrics} aria-label="Lead summary">
            <article className={styles.totalMetric}><span>Total Leads</span><strong>{summary.total}</strong><small>Selected reporting period</small></article>
            <article className={styles.newMetric}><span>New Leads</span><strong>{summary.newLeads}</strong><small>Waiting to begin</small></article>
            <article className={styles.rejectedMetric}><span>Rejected Leads</span><strong>{summary.rejected}</strong><small>Closed or unsuitable</small></article>
            <article className={styles.nurtureMetric}><span>Nurture Leads</span><strong>{summary.nurture}</strong><small>Future opportunity</small></article>
            <article className={styles.assignedMetric}><span>Assigned Leads</span><strong>{summary.assigned}</strong><small>Includes working and no contact</small></article>
            <article className={styles.approvedMetric}><span>Approved Leads</span><strong>{summary.approved}</strong><small>Qualified to progress</small></article>
            <article className={styles.needsActionMetric}><span>Need Attention</span><strong>{needsActionCount}</strong><small>Overdue or missing contact time</small><a href="#missed-contact-reviews">{missedReviews.filter((item) => item.status !== "Reviewed").length} missed times to review ↓</a></article>
          </section>

          <section className={styles.repQuickReport} aria-label="Rep quick report">
            <div className={styles.repQuickHeading}>
              <div><span>Rep Quick Report</span><h2>Total Leads and Rep Allocation</h2></div>
              <small>{dateFrom || dateTo ? `${dateFrom || "Start"} to ${dateTo || "Today"}` : "All dates"}</small>
            </div>
            <div className={`${styles.allocationBoard} ${styles.repQuickBoard}`}>
              <div className={`${styles.allocationGrid} ${styles.repQuickGrid}`}>
                {teamAllocationSummary.map((rep) => (
                  <article key={rep.slotId} className={rep.needsAction ? styles.repNeedsAction : ""}>
                    <div><span><strong>{rep.name}</strong></span></div>
                    <b>{rep.count}</b>
                    {rep.name !== "New User" && <small>Allocated in {reportYear}: {allocations.get(rep.name)?.size ?? 0}</small>}
                    <div className={styles.allocationBar} aria-label={`${rep.name} lead status mix`}>
                      <span className={styles.barNew} style={{ width: `${rep.count ? (rep.status.newLeads / rep.count) * 100 : 0}%` }} />
                      <span className={styles.barApproved} style={{ width: `${rep.count ? (rep.status.approved / rep.count) * 100 : 0}%` }} />
                      <span className={styles.barRejected} style={{ width: `${rep.count ? (rep.status.rejected / rep.count) * 100 : 0}%` }} />
                      <span className={styles.barNurture} style={{ width: `${rep.count ? (rep.status.nurture / rep.count) * 100 : 0}%` }} />
                      <span className={styles.barAssigned} style={{ width: `${rep.count ? (rep.status.assigned / rep.count) * 100 : 0}%` }} />
                    </div>
                    <div className={styles.statusHover}>
                      <strong>Lead Status</strong>
                      <span>New <b>{rep.status.newLeads}</b></span>
                      <span>Approved <b>{rep.status.approved}</b></span>
                      <span>Rejected <b>{rep.status.rejected}</b></span>
                      <span>Nurture <b>{rep.status.nurture}</b></span>
                      <span>Assigned <b>{rep.status.assigned}</b></span>
                      <span className={styles.hoverAction}>Need Attention <b>{rep.needsAction}</b></span>
                    </div>
                  </article>
                ))}
              </div>
              <div className={`${styles.allocationTotals} ${styles.repQuickTotals}`}>
                <article><span>Total Resi Leads</span><strong>{periodLeads.filter((lead) => lead.siteType === "Residential").length}</strong></article>
                <article><span>Total Com Leads</span><strong>{periodLeads.filter((lead) => lead.siteType === "Commercial").length}</strong></article>
              </div>
            </div>
          </section>

          <section className={styles.registerCard}>
            <div className={styles.registerHeading}>
              <div><span>Lead Register</span><h2>Your Overall Lead Picture</h2></div>
            </div>

            <div className={styles.viewTabs} role="tablist" aria-label="Lead register view">
              {(["Residential", "Commercial", "Total Leads"] as const).map((view) => (
                <button key={view} type="button" role="tab" aria-selected={registerView === view} className={registerView === view ? styles.activeTab : ""} onClick={() => setRegisterView(view)}>
                  <span>{view === "Residential" ? "⌂" : view === "Commercial" ? "▦" : "◎"}</span>{view}
                  <b>{view === "Total Leads" ? periodLeads.length : periodLeads.filter((lead) => lead.siteType === view).length}</b>
                </button>
              ))}
            </div>

            <form className={styles.filters} aria-label="Search leads" onSubmit={event => { event.preventDefault(); adjustView(); }}>
              <div className={styles.filterPanel}>
                <label className={styles.searchField}><span>Search Leads</span><div><b>⌕</b><input value={draftQuery} onChange={(event) => setDraftQuery(event.target.value)} placeholder="Lead ID, client, company, phone or email" /></div></label>
                <div className={styles.filterRow}>
                  <RegisterPeriodSelects month={draftMonth} year={draftYear} onMonth={setDraftMonth} onYear={setDraftYear} dates={[...createdRepLeads.map(lead => lead.leadCreationDate), ...reactivationEvents.filter(event => event.record.kind === "Lead").map(event => event.at)]} />
                  <label><span>From</span><input ref={fromInputRef} type="date" value={draftDateFrom} onChange={(event) => setDraftDateFrom(event.target.value)} /></label>
                  <label><span>To</span><input ref={toInputRef} type="date" value={draftDateTo} onChange={(event) => setDraftDateTo(event.target.value)} /></label>
                  <label><span>Rep Name</span><select value={draftRep} onChange={(event) => setDraftRep(event.target.value)}><option>All</option>{repNames.map((name) => <option key={name}>{name}</option>)}</select></label>
                </div>
              </div>
              <div className={styles.actionRow} aria-label="Lead register actions">
                <button type="submit" className={styles.adjustButton}><span>◫</span>Submit</button>
                <button type="button" className={styles.clearButton} onClick={resetFilters}><span>×</span>Clear</button>
                <button type="button" className={styles.reportButton} onClick={generateReport} disabled={!filteredLeads.length}><span>⇩</span>Generate Report</button>
                <Link href="/lead-creation" className={styles.createButton}><span>＋</span>Create Lead</Link>
              </div>
            </form>

            <div className={styles.resultBar}>
              <span><b>{filteredLeads.length}</b> {registerView === "Total Leads" ? "leads included in allocation totals" : `${registerView} leads shown`}</span>
              <small>{dateFrom || dateTo ? `Reporting period: ${dateFrom || "Start"} to ${dateTo || "Today"}` : "Reporting period: All dates"}</small>
            </div>

            {registerView === "Total Leads" ? (
              <div className={styles.allocationView}>
                <div className={styles.allocationHeading}><span>Quick Board</span><h3>Total Leads and Rep Allocation</h3><p>See the company totals and hover over any rep to view their lead status mix.</p></div>
                <div className={styles.allocationBoard}>
                  <div className={styles.allocationTotals}>
                    <article><span>Total Leads</span><strong>{summary.total}</strong></article>
                    <article><span>Residential</span><strong>{periodLeads.filter((lead) => lead.siteType === "Residential").length}</strong></article>
                    <article><span>Commercial</span><strong>{periodLeads.filter((lead) => lead.siteType === "Commercial").length}</strong></article>
                    <article className={styles.actionTotal}><span>Need Attention</span><strong>{needsActionCount}</strong></article>
                  </div>
                  <div className={styles.allocationGrid}>
                    {allocationSummary.map((rep) => (
                      <article key={rep.name} className={rep.needsAction ? styles.repNeedsAction : ""}>
                        <div><i>{rep.name.split(" ").map((part) => part[0]).join("")}</i><span><strong>{rep.name}</strong><small>Rep Name</small></span></div>
                        <b>{rep.count}</b>
                        <div className={styles.allocationBar} aria-label={`${rep.name} lead status mix`}>
                          <span className={styles.barNew} style={{ width: `${rep.count ? (rep.status.newLeads / rep.count) * 100 : 0}%` }} />
                          <span className={styles.barApproved} style={{ width: `${rep.count ? (rep.status.approved / rep.count) * 100 : 0}%` }} />
                          <span className={styles.barRejected} style={{ width: `${rep.count ? (rep.status.rejected / rep.count) * 100 : 0}%` }} />
                          <span className={styles.barNurture} style={{ width: `${rep.count ? (rep.status.nurture / rep.count) * 100 : 0}%` }} />
                          <span className={styles.barAssigned} style={{ width: `${rep.count ? (rep.status.assigned / rep.count) * 100 : 0}%` }} />
                        </div>
                        <div className={styles.statusHover}>
                          <strong>Lead Status</strong>
                          <span>New <b>{rep.status.newLeads}</b></span>
                          <span>Approved <b>{rep.status.approved}</b></span>
                          <span>Rejected <b>{rep.status.rejected}</b></span>
                          <span>Nurture <b>{rep.status.nurture}</b></span>
                          <span>Assigned <b>{rep.status.assigned}</b></span>
                          <span className={styles.hoverAction}>Need Attention <b>{rep.needsAction}</b></span>
                        </div>
                      </article>
                    ))}
                  </div>
                </div>
              </div>
            ) : <CrmScrollArea className={styles.tableWrap} aria-label="Lead register">
              <table className="crm-front-register">
                <thead>
                  <tr>
                    <th>Lead ID</th>
                    <th>Client Name</th>
                    <th>Lead Status</th>
                    <th>Lead Owner</th>
                    <th>Lead Source</th>
                    <th>{LEAD_TYPE_LABEL}</th>
                    <th>Bill Amount</th>
                    <th>Book Date - Time</th>
                    <th>Lead Notes</th>
                    <th>Creation Log</th>
                    <th>Last Activity</th>
                    <th>Month</th>
                    <th>Year</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredLeads.map((lead) => (
                    <tr key={lead.id}>
                      <td><strong className={styles.leadId}>{lead.leadNumber ?? (lead.leadOwner === "Unassigned" ? "Awaiting allocation" : lead.id)}</strong></td>
                      <td><Link className={`${styles.clientLink} crm-record-name`} href={`/client-profile?leadId=${lead.id}`}>{lead.clientName}</Link></td>
                      <td><span className={`${styles.status} ${styles[lead.leadStatus.toLowerCase().replace(/[^a-z0-9]/g, "")]}`}>{lead.leadStatus}</span>{actionFlags.get(lead.id)?.needsAction && <span className={styles.actionFlag} title={actionFlags.get(lead.id)?.reason}>Need Attention</span>}</td>
                      <td><span className={styles.owner}>{lead.leadOwner}</span>{lead.leadOwner === "Unassigned" && <Link href={`/reactivation?leadId=${encodeURIComponent(lead.id)}`}>Allocate lead →</Link>}</td>
                      <td>{lead.leadSource}</td>
                      <td>{getLeadSourceType(lead.leadSource, lead.leadRelationship) ?? "—"}</td>
                      <td>{lead.billAmount !== undefined ? `$${lead.billAmount.toLocaleString("en-AU")}` : "Not Given"}</td>
                      <td>{lead.bookDateTime ? dateTimeFormatter.format(new Date(lead.bookDateTime)) : lead.contactDueAt ? <span className={styles.contactDue}>Contact by {contactScheduleLabel(lead.contactDueAt)}</span> : <span className={styles.actionFlag}>Contact time required</span>}</td>
                      <td><p className={styles.notes}>{lead.leadNotes}</p></td>
                      <td>{dateFormatter.format(new Date(lead.leadCreationDate))}</td>
                      <td>{lead.lastActivity}</td>
                      <td>{leadMonthLabel(lead)}</td>
                      <td>{lead.year}</td>
                    </tr>
                  ))}
                  {!filteredLeads.length && (
                    <tr><td colSpan={13}><div className={styles.emptyState}><strong>No leads match this view.</strong><span>Clear the search or reporting period and try again.</span></div></td></tr>
                  )}
                </tbody>
              </table>
            </CrmScrollArea>}
          </section>

          <section id="missed-contact-reviews" className={styles.missedReviewPanel} aria-label="Missed contact reviews">
            <header><div><span>MANAGEMENT REVIEW</span><h2>Missed Contact Times</h2><p>Missed deadlines remain recorded even after a lead moves stage. Review the rep&apos;s reason before closing an item.</p></div><strong>{missedReviews.filter((item) => item.status !== "Reviewed").length} pending</strong></header>
            {missedReviews.length ? <div className={styles.missedReviewList}>{[...missedReviews].sort((a, b) => Date.parse(b.detectedAt) - Date.parse(a.detectedAt)).map((item) => {
              const lead = createdRepLeads.find((row) => row.id === item.leadId);
              return <article key={item.id}><div><b>{item.clientName || repLeadWorkspace[item.leadId]?.clientName || lead?.clientName || item.leadId}</b><small>{item.leadOwner || repLeadWorkspace[item.leadId]?.leadOwner || lead?.leadOwner || "Rep"} · Due {dateTimeFormatter.format(new Date(item.dueAt))}</small>{item.scheduledFor && !isContactDateOnly(item.scheduledFor) && <small>Booked time · {contactScheduleLabel(item.scheduledFor)}</small>}{item.lateContactAt ? <small>Client reached {dateTimeFormatter.format(new Date(item.lateContactAt))} · {lateContactDelay(item.dueAt, item.lateContactAt)}</small> : item.lateAttemptAt && <small>Call attempted {dateTimeFormatter.format(new Date(item.lateAttemptAt))} · {lateContactDelay(item.dueAt, item.lateAttemptAt)}</small>}</div><p>{item.reason || "Rep reason still required"}</p><span>{item.status}</span><button type="button" disabled={!item.reason.trim() || item.status === "Reviewed"} onClick={() => markReviewComplete(item.id)}>{item.status === "Reviewed" ? "Reviewed" : "Mark Reviewed"}</button></article>;
            })}</div> : <p className={styles.noMissedReviews}>No missed contact times recorded in this review workspace.</p>}
          </section>

          <section className={styles.scopeNote}>
            <div><span>What You See Here</span><strong>The lead summary that helps you act.</strong></div>
            <p>Roof Type, Phase Type, Height, files and the rest of the site detail stay inside the linked client record. This page remains the fast overall picture.</p>
          </section>
        </div>
      </section>
    </main>
  );
}

