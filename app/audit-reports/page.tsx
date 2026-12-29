"use client";

import { crmDateFormatter } from "@/lib/crm-date.mjs";
import { CrmScrollArea } from "@/components/crm-scroll-area";
import { RegisterPeriodSelects } from "@/components/register-period-selects";
import { fitsRegisterPeriod } from "@/lib/register-period";
import Image from "next/image";
import { useEffect, useState } from "react";
import { CrmSidebarNav } from "@/components/crm-sidebar-nav";
import { commsHistoryPrefix, readCommsHistory, type CommsHistoryEntry } from "@/lib/comms-history";
import styles from "./audit-reports.module.css";
import { RepPerformanceReport } from "./rep-performance-report";
import commsStyles from "../commissions/commissions.module.css";

type ReportKey = "comms" | "inventory" | "leads";

const reports: { key: ReportKey; name: string; purpose: string }[] = [
  { key: "comms", name: "Comms Report", purpose: "Approved, estimated, accurate, paid and outstanding Comms by period and rep." },
  { key: "inventory", name: "Inventory Report", purpose: "Product movement, sales volume and rep contribution by product, category and period." },
  { key: "leads", name: "Lead Report", purpose: "Lead volume, allocation, status movement, response timing and outcomes." },
];

const inventoryDraft = [
  "Search by date range, month, category, brand, product and rep.",
  "Show which products sold most and the quantity sold in the selected period.",
  "Break every product total down by rep—for example, 50 FoxESS units: Jack 14, Jaya 12 and the remaining reps.",
  "Compare Actual Stock, Reserved Stock, Sold Quantity and Stock in Hand without changing operational inventory records.",
  "Allow management to generate and export the Inventory Report after its final fields are approved.",
];

export default function AuditReportsPage() {
  const [activeReport, setActiveReport] = useState<ReportKey>("inventory");
  useEffect(() => {
    if (window.location.hash === "#comms-activity") setActiveReport("comms");
    if (window.location.hash === "#rep-performance") setActiveReport("leads");
  }, []);
  return <main className={styles.app}>
    <aside className={styles.sidebar}>
      <div className={styles.logo}><Image src="/yello-energy-group-logo.jpg" alt="Yello Energy Group" width={529} height={139} priority /></div>
      <CrmSidebarNav active="audit-reports" view="management" />
    </aside>
    <section className={styles.workspace}>
      <header className={styles.topbar}><div><span>COMPANY VIEW</span><strong>Audit & Reports</strong></div><b>Management Only</b></header>
      <div className={styles.content}>
        <section data-crm-hero className={`crm-workspace-hero ${styles.hero}`}><span>CENTRAL SALES INTELLIGENCE</span><h1>One Place for the Complete Sales Picture.</h1><p>Sales audit history and report generation will live here. Operational pages will feed this section without duplicating competing reports.</p></section>
        <nav className={styles.reportTabs} aria-label="Sales reports">{reports.map((report, index) => <button key={report.key} type="button" className={activeReport === report.key ? styles.activeReport : ""} onClick={() => setActiveReport(report.key)}><span>REPORT {index + 1}</span><strong>{report.name}</strong><small>{report.purpose}</small></button>)}</nav>
        {activeReport === "inventory" && <section className={styles.reportDraft}>
          <header><div><span>QUICK DRAFT · BUILD REGISTER</span><h2>Inventory Report</h2></div><b>Planned</b></header>
          <p>This report analyses inventory movement and selling performance. Stock entry and day-to-day availability remain inside Inventory → Stock Levels.</p>
          <div className={styles.draftGrid}>{inventoryDraft.map((item, index) => <article key={item}><i>{index + 1}</i><span>{item}</span></article>)}</div>
        </section>}
        {activeReport === "comms" && <CommsActivity />}
        {activeReport === "leads" && <RepPerformanceReport />}
        {activeReport === "inventory" && <aside className={styles.note}><strong>Structure reserved</strong><span>These entries prevent the reports from being forgotten. They are scoped drafts only; calculations and report outputs will be built after their source fields are approved.</span></aside>}
      </div>
    </section>
  </main>;
}

const auditDate = crmDateFormatter({ dateStyle: "medium", timeStyle: "short", timeZone: "Australia/Sydney" });

function CommsActivity() {
  const [entries, setEntries] = useState<CommsHistoryEntry[]>([]);
  const [unavailable, setUnavailable] = useState(false);
  const empty = { month: "", year: "" };
  const [draft, setDraft] = useState(empty);
  const [period, setPeriod] = useState(empty);
  const shown = entries.filter(entry => fitsRegisterPeriod(entry.at, period.month, period.year));
  useEffect(() => {
    function refresh() {
      try { setEntries(readCommsHistory()); setUnavailable(false); }
      catch { setUnavailable(true); }
    }
    function onStorage(event: StorageEvent) {
      if (!event.key || event.key.startsWith(commsHistoryPrefix)) refresh();
    }
    refresh();
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  return <section id="comms-activity" className={styles.reportDraft} aria-labelledby="comms-activity-heading">
    <header><div><span>RECORDED CHANGES</span><h2 id="comms-activity-heading">Comms change history</h2></div></header>
    <form className="crm-period-search" aria-label="Search Comms history" onSubmit={event => { event.preventDefault(); setPeriod(draft); }}>
      <RegisterPeriodSelects month={draft.month} year={draft.year} onMonth={month => setDraft({ ...draft, month })} onYear={year => setDraft({ ...draft, year })} dates={entries.map(entry => entry.at)} />
      <button type="submit">Submit</button><button type="button" onClick={() => { setPeriod(empty); setDraft(empty); }}>Clear</button>
    </form>
    {unavailable ? <p role="status">Comms history is unavailable in this browser.</p> : shown.length
      ? <CrmScrollArea className={commsStyles.activityTable} aria-label="Activity log"><table className="crm-front-register">
        <thead><tr><th>Date and time (Sydney)</th><th>Actor</th><th>Record</th><th>Field</th><th>Previous value</th><th>New value</th></tr></thead>
        <tbody>{[...shown].reverse().map(entry => <tr key={entry.id}>
          <td><time dateTime={entry.at}>{auditDate.format(new Date(entry.at))}</time></td><td>{entry.actor}</td><td>{entry.target}</td>
          <td>{entry.field}</td><td>{entry.previous}</td><td>{entry.next}</td>
        </tr>)}</tbody>
      </table></CrmScrollArea> : <p>No recorded Comms changes match these filters.</p>}
  </section>;
}
