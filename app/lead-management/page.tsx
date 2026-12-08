"use client";

import Image from "next/image";
import Link from "@/components/review-link";
import { applyLeadReactivation, loadReactivationEvents, type ReactivationEvent } from "@/lib/reactivation";
import { CrmSidebarNav } from "@/components/crm-sidebar-nav";
import { useEffect, useMemo, useRef, useState } from "react";
import { appendLeadWorkEntry, loadCreatedRepLeads, loadMissedContactReviews, loadRepWorkspace, MissedContactReview, StoredLeadWorkspace, saveMissedContactReviews } from "@/lib/leads/rep-workspace-storage";
import {
  getLeadActionFlag,
  leadStatusSummary,
  LeadSiteType,
  LeadSummary,
} from "@/lib/leads/lead-management";
import styles from "./lead-management.module.css";

export const previewLeads: LeadSummary[] = [
  {
    id: "PL-001000",
    leadCost: 50,
    leadOwner: "Jack",
    leadStatus: "Assigned",
    leadType: "New Site",
    leadSource: "Internet - Solar Choice",
    clientName: "Ava Morgan",
    siteType: "Residential",
    leadCreationDate: "2026-10-17T09:15:00+11:00",
    bookDateTime: "2026-10-18T10:30:00+11:00",
    leadNotes: "Review the latest electricity bill before the call.",
    month: "October",
    year: 2026,
    lastActivity: "Bill uploaded · 9:22 am",
    nextAction: "Call booked · Tomorrow 10:30 am",
    statusChangedAt: "2026-10-17T09:15:00+11:00",
    contactDueAt: "2026-10-17T11:00:00+11:00",
    contact: "0400 000 101",
    email: "ava@example.com",
  },
  {
    id: "AL-001014",
    leadCost: 50,
    leadOwner: "Jack",
    leadStatus: "Approved",
    leadType: "Existing PV",
    leadSource: "Yello - Referral",
    clientName: "Noah Bennett",
    siteType: "Residential",
    leadCreationDate: "2026-10-11T13:40:00+11:00",
    bookDateTime: "2026-10-17T14:00:00+11:00",
    leadNotes: "Interested in adding battery storage to existing PV.",
    month: "October",
    year: 2026,
    lastActivity: "Outbound call · Yesterday",
    nextAction: "Prepare battery options · Today",
    statusChangedAt: "2026-10-15T09:10:00+11:00",
    lastContactAt: "2026-10-16T15:20:00+11:00",
    contact: "0400 000 114",
    email: "noah@example.com",
  },
  {
    id: "NL-001021",
    leadCost: 50,
    leadOwner: "Jaya",
    leadStatus: "Nurture",
    leadType: "New Construction",
    leadSource: "Internet - Energy Smart",
    clientName: "Mia Carter",
    siteType: "Residential",
    leadCreationDate: "2026-09-28T11:05:00+10:00",
    leadNotes: "Construction timing is still being confirmed.",
    month: "September",
    year: 2026,
    lastActivity: "Email sent · 2 days ago",
    nextAction: "Follow up · 24 Oct",
    statusChangedAt: "2026-10-10T09:00:00+11:00",
    lastContactAt: "2026-10-15T11:45:00+11:00",
    contact: "0400 000 121",
    email: "mia@example.com",
  },
  {
    id: "PL-001032",
    leadCost: 375,
    leadOwner: "Phillip",
    leadStatus: "Working On It",
    leadType: "New Site",
    leadSource: "Advert - Meta Ad",
    clientName: "Ethan Brooks",
    companyName: "Brooks Cold Storage",
    siteType: "Commercial",
    leadCreationDate: "2026-10-16T15:18:00+11:00",
    bookDateTime: "2026-10-21T09:00:00+11:00",
    leadNotes: "Needs a usage review before system sizing.",
    month: "October",
    year: 2026,
    lastActivity: "Inbound call · 4:12 pm",
    nextAction: "Site consultation · 21 Oct",
    statusChangedAt: "2026-10-16T16:20:00+11:00",
    lastContactAt: "2026-10-16T16:12:00+11:00",
    contactDueAt: "2026-10-17T10:00:00+11:00",
    contact: "02 9000 1032",
    email: "ethan@example.com",
  },
  {
    id: "DEAL-001041",
    leadCost: 50,
    leadOwner: "Charisma",
    leadStatus: "Approved",
    leadType: "ADD PV",
    leadSource: "Yello - Self Generated",
    clientName: "Olivia Singh",
    companyName: "Singh Family Grocer",
    siteType: "Commercial",
    leadCreationDate: "2026-10-05T08:30:00+11:00",
    bookDateTime: "2026-10-09T12:30:00+11:00",
    leadNotes: "Approved lead progressing to proposal preparation.",
    month: "October",
    year: 2026,
    lastActivity: "Lead approved · 9 Oct",
    nextAction: "Open Client Profile",
    statusChangedAt: "2026-10-09T13:00:00+11:00",
    lastContactAt: "2026-10-09T12:45:00+11:00",
    contact: "02 9000 1041",
    email: "olivia@example.com",
  },
  {
    id: "PL-001055",
    leadCost: 50,
    leadOwner: "Alex",
    leadStatus: "No Contact",
    leadType: "Not Given",
    leadSource: "Call Centre - 1",
    clientName: "Liam Wilson",
    companyName: "Wilson Office Suites",
    siteType: "Commercial",
    leadCreationDate: "2026-09-19T16:45:00+10:00",
    leadNotes: "Contact attempt required before qualification.",
    month: "September",
    year: 2026,
    lastActivity: "Missed call · 19 Sep",
    nextAction: "Retry contact",
    statusChangedAt: "2026-09-19T16:45:00+10:00",
    contactDueAt: "2026-09-20T10:00:00+10:00",
    contact: "02 9000 1055",
  },
  {
    id: "PL-001063",
    leadCost: 50,
    leadOwner: "Sam",
    leadStatus: "New Lead",
    leadType: "New Site",
    leadSource: "Yello - Internal",
    clientName: "Grace Taylor",
    siteType: "Residential",
    leadCreationDate: "2026-10-17T10:55:00+11:00",
    leadNotes: "New enquiry waiting for first contact.",
    month: "October",
    year: 2026,
    lastActivity: "Lead created · 10:55 am",
    nextAction: "Make first contact",
    statusChangedAt: "2026-10-17T10:55:00+11:00",
    contactDueAt: "2026-10-17T13:00:00+11:00",
    contact: "0400 000 163",
    email: "grace@example.com",
  },
  {
    id: "DC-001071",
    leadCost: 50,
    leadOwner: "Nathan",
    leadStatus: "Rejected",
    leadType: "Not Given",
    leadSource: "Call Centre - 2",
    clientName: "Lucas Martin",
    companyName: "Martin Service Centre",
    siteType: "Commercial",
    leadCreationDate: "2026-09-12T14:25:00+10:00",
    leadNotes: "Lead did not meet the current qualification requirements.",
    month: "September",
    year: 2026,
    lastActivity: "Lead closed · 14 Sep",
    nextAction: "No action required",
    statusChangedAt: "2026-09-14T10:10:00+10:00",
    contact: "02 9000 1071",
  },
  {
    id: "PL-009001",
    leadCost: 0,
    leadOwner: "Vick",
    leadStatus: "New Lead",
    leadType: "New Site",
    leadSource: "Yello - Internal",
    clientName: "Demo Residential 01",
    siteType: "Residential",
    leadCreationDate: "2026-10-17T11:10:00+11:00",
    leadNotes: "Generic demonstration record for the lead register.",
    month: "October",
    year: 2026,
    lastActivity: "Demo lead created",
    nextAction: "Make first contact",
    statusChangedAt: "2026-10-17T11:10:00+11:00",
    contactDueAt: "2026-10-17T15:00:00+11:00",
    contact: "0400 900 001",
    email: "demo.residential01@example.com",
  },
  {
    id: "PL-009002",
    leadCost: 0,
    leadOwner: "Jaya",
    leadStatus: "Assigned",
    leadType: "Existing PV",
    leadSource: "Yello - Referral",
    clientName: "Demo Residential 02",
    siteType: "Residential",
    leadCreationDate: "2026-10-16T10:20:00+11:00",
    bookDateTime: "2026-10-20T11:00:00+11:00",
    leadNotes: "Generic demonstration record for the lead register.",
    month: "October",
    year: 2026,
    lastActivity: "Demo appointment booked",
    nextAction: "Review electricity bill",
    statusChangedAt: "2026-10-16T10:40:00+11:00",
    lastContactAt: "2026-10-16T10:35:00+11:00",
    contact: "0400 900 002",
    email: "demo.residential02@example.com",
  },
  {
    id: "AL-009003",
    leadCost: 0,
    leadOwner: "Charisma",
    leadStatus: "Approved",
    leadType: "New Construction",
    leadSource: "Yello - Self Generated",
    clientName: "Demo Residential 03",
    siteType: "Residential",
    leadCreationDate: "2026-10-15T09:05:00+11:00",
    leadNotes: "Generic demonstration record for the lead register.",
    month: "October",
    year: 2026,
    lastActivity: "Demo lead approved",
    nextAction: "Prepare proposal",
    statusChangedAt: "2026-10-16T13:00:00+11:00",
    lastContactAt: "2026-10-16T12:45:00+11:00",
    contact: "0400 900 003",
    email: "demo.residential03@example.com",
  },
  {
    id: "NL-009004",
    leadCost: 0,
    leadOwner: "Sam",
    leadStatus: "Nurture",
    leadType: "New Site",
    leadSource: "Advert - Meta Ad",
    clientName: "Demo Residential 04",
    siteType: "Residential",
    leadCreationDate: "2026-10-14T14:15:00+11:00",
    leadNotes: "Generic demonstration record for the lead register.",
    month: "October",
    year: 2026,
    lastActivity: "Demo follow-up completed",
    nextAction: "Follow up next month",
    statusChangedAt: "2026-10-15T11:00:00+11:00",
    lastContactAt: "2026-10-15T10:50:00+11:00",
    contact: "0400 900 004",
    email: "demo.residential04@example.com",
  },
  {
    id: "PL-009005",
    leadCost: 0,
    leadOwner: "Alex",
    leadStatus: "Working On It",
    leadType: "ADD PV",
    leadSource: "Call Centre - 1",
    clientName: "Demo Residential 05",
    siteType: "Residential",
    leadCreationDate: "2026-10-13T12:30:00+11:00",
    bookDateTime: "2026-10-19T15:30:00+11:00",
    leadNotes: "Generic demonstration record for the lead register.",
    month: "October",
    year: 2026,
    lastActivity: "Demo call completed",
    nextAction: "Confirm system size",
    statusChangedAt: "2026-10-14T09:00:00+11:00",
    lastContactAt: "2026-10-14T08:55:00+11:00",
    contact: "0400 900 005",
    email: "demo.residential05@example.com",
  },
  {
    id: "PL-009006",
    leadCost: 0,
    leadOwner: "Nathan",
    leadStatus: "No Contact",
    leadType: "Not Given",
    leadSource: "Internet - Energy Smart",
    clientName: "Demo Residential 06",
    siteType: "Residential",
    leadCreationDate: "2026-10-12T16:00:00+11:00",
    leadNotes: "Generic demonstration record for the lead register.",
    month: "October",
    year: 2026,
    lastActivity: "Demo contact attempt",
    nextAction: "Retry contact",
    statusChangedAt: "2026-10-12T16:00:00+11:00",
    contactDueAt: "2026-10-13T10:00:00+11:00",
    contact: "0400 900 006",
    email: "demo.residential06@example.com",
  },
  {
    id: "DC-009007",
    leadCost: 0,
    leadOwner: "Phillip",
    leadStatus: "Rejected",
    leadType: "New Site",
    leadSource: "Call Centre - 2",
    clientName: "Demo Residential 07",
    siteType: "Residential",
    leadCreationDate: "2026-10-10T10:45:00+11:00",
    leadNotes: "Generic demonstration record for the lead register.",
    month: "October",
    year: 2026,
    lastActivity: "Demo lead closed",
    nextAction: "No action required",
    statusChangedAt: "2026-10-11T09:30:00+11:00",
    lastContactAt: "2026-10-11T09:20:00+11:00",
    contact: "0400 900 007",
    email: "demo.residential07@example.com",
  },
  {
    id: "PL-009008",
    leadCost: 0,
    leadOwner: "Jack",
    leadStatus: "Assigned",
    leadType: "New Site",
    leadSource: "Internet - Solar Choice",
    clientName: "Demo Commercial 01",
    companyName: "Demo Commercial Company 01",
    siteType: "Commercial",
    leadCreationDate: "2026-10-17T08:40:00+11:00",
    bookDateTime: "2026-10-22T10:00:00+11:00",
    leadNotes: "Generic demonstration record for the lead register.",
    month: "October",
    year: 2026,
    lastActivity: "Demo consultation booked",
    nextAction: "Review interval data",
    statusChangedAt: "2026-10-17T09:00:00+11:00",
    lastContactAt: "2026-10-17T08:55:00+11:00",
    contact: "02 9009 0008",
    email: "demo.commercial01@example.com",
  },
  {
    id: "AL-009009",
    leadCost: 0,
    leadOwner: "Vick",
    leadStatus: "Approved",
    leadType: "Existing PV",
    leadSource: "Yello - Referral",
    clientName: "Demo Commercial 02",
    companyName: "Demo Commercial Company 02",
    siteType: "Commercial",
    leadCreationDate: "2026-10-09T13:25:00+11:00",
    leadNotes: "Generic demonstration record for the lead register.",
    month: "October",
    year: 2026,
    lastActivity: "Demo lead approved",
    nextAction: "Prepare commercial options",
    statusChangedAt: "2026-10-12T14:00:00+11:00",
    lastContactAt: "2026-10-12T13:45:00+11:00",
    contact: "02 9009 0009",
    email: "demo.commercial02@example.com",
  },
  {
    id: "PL-009010",
    leadCost: 0,
    leadOwner: "Jaya",
    leadStatus: "New Lead",
    leadType: "New Construction",
    leadSource: "Advert - SEO",
    clientName: "Demo Commercial 03",
    companyName: "Demo Commercial Company 03",
    siteType: "Commercial",
    leadCreationDate: "2026-10-17T11:35:00+11:00",
    leadNotes: "Generic demonstration record for the lead register.",
    month: "October",
    year: 2026,
    lastActivity: "Demo lead created",
    nextAction: "Make first contact",
    statusChangedAt: "2026-10-17T11:35:00+11:00",
    contactDueAt: "2026-10-17T15:30:00+11:00",
    contact: "02 9009 0010",
    email: "demo.commercial03@example.com",
  },
];

const dateFormatter = new Intl.DateTimeFormat("en-AU", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});

const dateTimeFormatter = new Intl.DateTimeFormat("en-AU", {
  day: "2-digit",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
});

const previewNow = new Date("2026-10-17T12:00:00+11:00");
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
    appendLeadWorkEntry({ id: crypto.randomUUID(), leadId: target.leadId, createdAt: reviewedAt, kind: "Missed Deadline", detail: "Management reviewed the missed contact reason." });
  };
  const [query, setQuery] = useState("");
  const [repName, setRepName] = useState("All");
  const [draftDateFrom, setDraftDateFrom] = useState("");
  const [draftDateTo, setDraftDateTo] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const fromInputRef = useRef<HTMLInputElement>(null);
  const toInputRef = useRef<HTMLInputElement>(null);

  const repNames = useMemo(() => [...teamRepSlots.filter((name) => name !== "New User"), "Unassigned"], []);

  const periodLeads = useMemo(() => {
    const from = dateFrom ? new Date(`${dateFrom}T00:00:00`) : null;
    const to = dateTo ? new Date(`${dateTo}T23:59:59`) : null;
    return [...previewLeads, ...createdRepLeads]
      .map((lead) => applyLeadReactivation({ ...lead, ...repLeadWorkspace[lead.id] }, reactivationEvents))
      .filter((lead) => {
        if (repName !== "All" && lead.leadOwner !== repName) return false;
        const created = new Date(lead.leadCreationDate);
        if (from && created < from) return false;
        if (to && created > to) return false;
        return true;
      });
  }, [createdRepLeads, dateFrom, dateTo, reactivationEvents, repLeadWorkspace, repName]);

  const filteredLeads = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();

    return periodLeads.filter((lead) => {
      if (registerView !== "Total Leads" && lead.siteType !== registerView) return false;
      if (!normalizedQuery) return true;
      return [
        lead.id,
        lead.clientName,
        lead.companyName,
        lead.leadOwner,
        lead.leadStatus,
        lead.leadType,
        lead.leadSource,
        lead.contact,
        lead.email,
      ].some((value) => value?.toLowerCase().includes(normalizedQuery));
    });
  }, [periodLeads, query, registerView]);

  const summary = useMemo(() => leadStatusSummary(periodLeads), [periodLeads]);

  const actionFlags = useMemo(
    () => new Map(periodLeads.map((lead) => [lead.id, getLeadActionFlag(lead, previewNow)])),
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
    setRepName("All");
    setDraftDateFrom("");
    setDraftDateTo("");
    setDateFrom("");
    setDateTo("");
  };

  const adjustView = () => {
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
        ["Rep Name", "Number of Leads"],
        ...allocationSummary.map((rep) => [rep.name, rep.count]),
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
      "Bill Amount",
      "Book Date - Time",
      "Lead Notes",
      "Lead Creation Date",
      "Last Activity",
      "Month",
      "Year",
    ];
    const rows = filteredLeads.map((lead) => [
      lead.id,
      lead.clientName,
      lead.leadStatus,
      lead.leadOwner,
      lead.leadSource,
      lead.bookDateTime
        ? dateTimeFormatter.format(new Date(lead.bookDateTime))
        : lead.contactDueAt
          ? `Contact by ${dateTimeFormatter.format(new Date(lead.contactDueAt))}`
          : "Contact time required",
      lead.leadNotes,
      dateFormatter.format(new Date(lead.leadCreationDate)),
      lead.lastActivity,
      lead.month,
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

          <section className={styles.hero}>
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
                    <div><i>{rep.name.split(" ").map((part) => part[0]).join("")}</i><span><strong>{rep.name}</strong></span></div>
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

            <div className={styles.filters}>
              <div className={styles.filterPanel}>
                <label className={styles.searchField}><span>Search Leads</span><div><b>⌕</b><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Lead ID, client, company, phone or email" /></div></label>
                <div className={styles.filterRow}>
                  <label><span>From</span><input ref={fromInputRef} type="date" value={draftDateFrom} onChange={(event) => setDraftDateFrom(event.target.value)} /></label>
                  <label><span>To</span><input ref={toInputRef} type="date" value={draftDateTo} onChange={(event) => setDraftDateTo(event.target.value)} /></label>
                  <label><span>Rep Name</span><select value={repName} onChange={(event) => setRepName(event.target.value)}><option>All</option>{repNames.map((name) => <option key={name}>{name}</option>)}</select></label>
                </div>
              </div>
              <div className={styles.actionRow} aria-label="Lead register actions">
                <button type="button" className={styles.adjustButton} onClick={adjustView}><span>◫</span>Adjust View</button>
                <button type="button" className={styles.clearButton} onClick={resetFilters}><span>×</span>Clear</button>
                <button type="button" className={styles.reportButton} onClick={generateReport} disabled={!filteredLeads.length}><span>⇩</span>Generate Report</button>
                <Link href="/lead-creation" className={styles.createButton}><span>＋</span>Create Lead</Link>
              </div>
            </div>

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
            ) : <div className={styles.tableWrap}>
              <table>
                <thead>
                  <tr>
                    <th>Lead ID</th>
                    <th>Client Name</th>
                    <th>Lead Status</th>
                    <th>Lead Owner</th>
                    <th>Lead Source</th>
                    <th>Bill Amount</th>
                    <th>Book Date - Time</th>
                    <th>Lead Notes</th>
                    <th>Lead Creation Date</th>
                    <th>Last Activity</th>
                    <th>Month</th>
                    <th>Year</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredLeads.map((lead) => (
                    <tr key={lead.id}>
                      <td><strong className={styles.leadId}>{lead.id}</strong></td>
                      <td><Link className={styles.clientLink} href={`/client-profile?leadId=${lead.id}`}>{lead.clientName}<span>Open record →</span></Link></td>
                      <td><span className={`${styles.status} ${styles[lead.leadStatus.toLowerCase().replace(/[^a-z0-9]/g, "")]}`}>{lead.leadStatus}</span>{actionFlags.get(lead.id)?.needsAction && <span className={styles.actionFlag} title={actionFlags.get(lead.id)?.reason}>Need Attention</span>}</td>
                      <td><span className={styles.owner}><i>{lead.leadOwner.split(" ").map((part) => part[0]).join("")}</i>{lead.leadOwner}</span>{lead.leadOwner === "Unassigned" && <Link href={`/reactivation?leadId=${encodeURIComponent(lead.id)}`}>Allocate lead →</Link>}</td>
                      <td>{lead.leadSource}</td>
                      <td>{lead.billAmount !== undefined ? `$${lead.billAmount.toLocaleString("en-AU")}` : "Not Given"}</td>
                      <td>{lead.bookDateTime ? dateTimeFormatter.format(new Date(lead.bookDateTime)) : lead.contactDueAt ? <span className={styles.contactDue}>Contact by {dateTimeFormatter.format(new Date(lead.contactDueAt))}</span> : <span className={styles.actionFlag}>Contact time required</span>}</td>
                      <td><p className={styles.notes}>{lead.leadNotes}</p></td>
                      <td>{dateFormatter.format(new Date(lead.leadCreationDate))}</td>
                      <td>{lead.lastActivity}</td>
                      <td>{lead.month}</td>
                      <td>{lead.year}</td>
                    </tr>
                  ))}
                  {!filteredLeads.length && (
                    <tr><td colSpan={12}><div className={styles.emptyState}><strong>No leads match this view.</strong><span>Clear the search or reporting period and try again.</span></div></td></tr>
                  )}
                </tbody>
              </table>
            </div>}
          </section>

          <section id="missed-contact-reviews" className={styles.missedReviewPanel} aria-label="Missed contact reviews">
            <header><div><span>MANAGEMENT REVIEW</span><h2>Missed Contact Times</h2><p>Missed deadlines remain recorded even after a lead moves stage. Review the rep&apos;s reason before closing an item.</p></div><strong>{missedReviews.filter((item) => item.status !== "Reviewed").length} pending</strong></header>
            {missedReviews.length ? <div className={styles.missedReviewList}>{[...missedReviews].sort((a, b) => Date.parse(b.detectedAt) - Date.parse(a.detectedAt)).map((item) => {
              const lead = [...previewLeads, ...createdRepLeads].find((row) => row.id === item.leadId);
              return <article key={item.id}><div><b>{item.clientName || repLeadWorkspace[item.leadId]?.clientName || lead?.clientName || item.leadId}</b><small>{item.leadOwner || repLeadWorkspace[item.leadId]?.leadOwner || lead?.leadOwner || "Rep"} · Due {dateTimeFormatter.format(new Date(item.dueAt))}</small></div><p>{item.reason || "Rep reason still required"}</p><span>{item.status}</span><button type="button" disabled={!item.reason.trim() || item.status === "Reviewed"} onClick={() => markReviewComplete(item.id)}>{item.status === "Reviewed" ? "Reviewed" : "Mark Reviewed"}</button></article>;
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

