"use client";

import Image from "next/image";
import { useState } from "react";
import { CrmSidebarNav } from "@/components/crm-sidebar-nav";
import styles from "./audit-reports.module.css";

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
  const current = reports.find((report) => report.key === activeReport) ?? reports[1];
  return <main className={styles.app}>
    <aside className={styles.sidebar}>
      <div className={styles.logo}><Image src="/yello-energy-group-logo.jpg" alt="Yello Energy Group" width={529} height={139} priority /></div>
      <CrmSidebarNav active="audit-reports" view="management" />
    </aside>
    <section className={styles.workspace}>
      <header className={styles.topbar}><div><span>COMPANY VIEW</span><strong>Audit & Reports</strong></div><b>Management Only</b></header>
      <div className={styles.content}>
        <section className={styles.hero}><span>CENTRAL SALES INTELLIGENCE</span><h1>One Place for the Complete Sales Picture.</h1><p>Sales audit history and report generation will live here. Operational pages will feed this section without duplicating competing reports.</p></section>
        <nav className={styles.reportTabs} aria-label="Planned sales reports">{reports.map((report, index) => <button key={report.key} type="button" className={activeReport === report.key ? styles.activeReport : ""} onClick={() => setActiveReport(report.key)}><span>REPORT {index + 1}</span><strong>{report.name}</strong><small>{report.purpose}</small></button>)}</nav>
        <section className={styles.reportDraft}><header><div><span>QUICK DRAFT · BUILD REGISTER</span><h2>{current.name}</h2></div><b>Planned</b></header>{activeReport === "inventory" ? <><p>This report analyses inventory movement and selling performance. Stock entry and day-to-day availability remain inside Inventory → Stock Levels.</p><div className={styles.draftGrid}>{inventoryDraft.map((item, index) => <article key={item}><i>{index + 1}</i><span>{item}</span></article>)}</div></> : <p>{current.purpose} The exact fields, permissions, filters and export format will be reviewed before this report is built.</p>}</section>
        <aside className={styles.note}><strong>Structure reserved</strong><span>These entries prevent the reports from being forgotten. They are scoped drafts only; calculations and report outputs will be built after their source fields are approved.</span></aside>
      </div>
    </section>
  </main>;
}
