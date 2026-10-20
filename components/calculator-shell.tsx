import Image from "next/image";
import Link from "next/link";
import { CrmSidebarNav, type CrmNavPage } from "@/components/crm-sidebar-nav";
import styles from "@/app/calculators/calculators.module.css";

export function CalculatorShell({ active, title, eyebrow, description, view = "management", financeSection = "vendors", children }: { active: CrmNavPage; title:string; eyebrow:string; description:string; view?:"management"|"rep"; financeSection?:"vendors"|"criteria"; children:React.ReactNode }) {
  return <main className={styles.app}>
    <aside className={styles.sidebar} style={{ position: "sticky", top: 0, height: "100vh", overflowY: "auto" }}><div className={styles.logo}><Image src="/yello-energy-group-logo.jpg" alt="Yello Energy Group" width={529} height={139} priority /></div><CrmSidebarNav active={active} view={view} /></aside>
    <section className={styles.workspace}>
      <header className={styles.topbar}><div><span>PRICING CONTROL</span><strong>{title}</strong></div><div><span>ACCESS</span><strong>{view === "management" ? "Management" : "Sales Rep"}</strong></div></header>
      <div className={styles.content}>
        <section className={styles.hero}><span className={styles.eyebrow}>{eyebrow}</span><h1>{title}</h1><p>{description}</p></section>
        <nav className={styles.tabs} aria-label="Rep calculators"><Link href="/stc-calculator" className={active === "stc-calculator" ? styles.active : ""}>STC Calculator</Link><Link href="/prc-calculator" className={active === "prc-calculator" ? styles.active : ""}>PRC Calculator</Link><a href="/finance-calculator?section=vendors&provider=interest-free" className={active === "finance-calculator" && financeSection === "vendors" ? styles.active : ""}>Vendor Calculators</a><a href="/finance-calculator?section=criteria" className={active === "finance-calculator" && financeSection === "criteria" ? styles.active : ""}>Finance Approval Criteria</a></nav>
        {children}
      </div>
    </section>
  </main>;
}
