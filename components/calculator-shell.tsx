import Image from "next/image";
import Link from "@/components/review-link";
import { CrmSidebarNav, type CrmNavPage } from "@/components/crm-sidebar-nav";
import styles from "@/app/calculators/calculators.module.css";

export function CalculatorShell({ active, title, eyebrow, description, view = "management", financeSection = "vendors", showCalculatorTabs = true, accessLabel, children }: { active: CrmNavPage; title:string; eyebrow:string; description:string; view?:"management"|"rep"; financeSection?:"vendors"|"criteria"; showCalculatorTabs?:boolean; accessLabel?:string; children:React.ReactNode }) {
  return <main className={styles.app}>
    <aside className={styles.sidebar} style={{ position: "sticky", top: 0, height: "100vh", overflowY: "auto" }}><div className={styles.logo}><Image src="/yello-energy-group-logo.jpg" alt="Yello Energy Group" width={529} height={139} priority /></div><CrmSidebarNav active={active} view={view} /></aside>
    <section className={styles.workspace}>
      <header className={styles.topbar}><div><span>PRICING CONTROL</span><strong>{title}</strong></div><div><span>ACCESS</span><strong>{accessLabel ?? (view === "management" ? "Management" : "Sales Rep")}</strong></div></header>
      <div className={styles.content}>
        <section data-crm-hero className={`crm-workspace-hero ${styles.hero}`}><span className={styles.eyebrow}>{eyebrow}</span><h1>{title}</h1><p>{description}</p></section>
        {showCalculatorTabs && <nav className={styles.tabs} aria-label="Rep calculators"><Link href="/stc-calculator" className={active === "stc-calculator" ? styles.active : ""}>STC Calculator</Link><Link href="/prc-calculator" className={active === "prc-calculator" ? styles.active : ""}>PRC Calculator</Link><a href="/finance-calculator?section=vendors&provider=plenti" className={active === "finance-calculator" && financeSection === "vendors" ? styles.active : ""}>Vendor Calculators</a><a href="/finance-calculator?section=criteria" className={active === "finance-calculator" && financeSection === "criteria" ? styles.active : ""}>Finance Approval Criteria</a></nav>}
        {children}
      </div>
    </section>
  </main>;
}
