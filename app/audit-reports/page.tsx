import Image from "next/image";
import { CrmSidebarNav } from "@/components/crm-sidebar-nav";
import styles from "./audit-reports.module.css";

const sources = [
  { name: "Leads", purpose: "Lead volume, allocation, status movement and response timing" },
  { name: "Deals", purpose: "Deal progress, outcomes, discounts and approval history" },
  { name: "Sale Submission", purpose: "Submission quality, missing items and handover outcomes" },
  { name: "Comms", purpose: "Approved, estimated, accurate, paid and outstanding comms" },
];

export default function AuditReportsPage() {
  return <main className={styles.app}>
    <aside className={styles.sidebar}>
      <div className={styles.logo}><Image src="/yello-energy-group-logo.jpg" alt="Yello Energy Group" width={529} height={139} priority /></div>
      <CrmSidebarNav active="audit-reports" view="management" />
    </aside>
    <section className={styles.workspace}>
      <header className={styles.topbar}><div><span>COMPANY VIEW</span><strong>Audit & Reports</strong></div><b>Management Only</b></header>
      <div className={styles.content}>
        <section className={styles.hero}><span>CENTRAL SALES INTELLIGENCE</span><h1>One Place for the Complete Sales Picture.</h1><p>Sales audit history and report generation will live here. Operational pages will feed this section without duplicating competing reports.</p></section>
        <section className={styles.sources}>{sources.map((source) => <article key={source.name}><span>DATA SOURCE</span><h2>{source.name}</h2><p>{source.purpose}</p><b>Planned</b></article>)}</section>
        <aside className={styles.note}><strong>Structure reserved</strong><span>The detailed report catalogue, permissions, date controls, exports and audit filters will be built only after their fields are approved.</span></aside>
      </div>
    </section>
  </main>;
}
