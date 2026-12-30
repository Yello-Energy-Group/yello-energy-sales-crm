"use client";

import { Suspense } from "react";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import Link from "@/components/review-link";
import { CrmSidebarNav } from "@/components/crm-sidebar-nav";
import { CrmThemePicker, useCrmTheme } from "@/components/crm-theme";
import { previewRepName } from "@/lib/reactivation";
import "../management-dashboard/dashboard.css";
import { RepWorkspace } from "./rep-workspace";
import styles from "./rep-overview.module.css";

export default function RepDashboardPage() {
  return <Suspense><RepDashboard /></Suspense>;
}

function RepDashboard() {
  const params = useSearchParams();
  const rep = previewRepName(params.get("rep"));
  const approvalsOpen = params.get("workspace") === "notifications" && params.get("section") === "approvals";
  const theme = useCrmTheme();
  const leadOrigin = params.get("fromLeads");
  const dealOrigin = params.get("fromDeals");
  const returnDealParams = new URLSearchParams({ rep });
  if (dealOrigin === "queue") returnDealParams.set("workspace", "queue");
  if (params.get("dealView") === "management") returnDealParams.set("view", "management");

  return <main className="db-app db-rep">
    <aside className="db-sidebar">
      <div className="db-logo"><Image src="/yello-energy-group-logo.jpg" alt="Yello Energy Group" width={529} height={139} priority /></div>
      <CrmSidebarNav active={approvalsOpen ? "approvals" : "rep"} view="rep" previewRep={rep} />
      <div className="crm-sidebar-identity"><b aria-hidden="true">{rep.slice(0, 1)}</b><div><strong>{rep}</strong><small>Sales Representative</small></div></div>
    </aside>
    <section className="db-workspace">
      <header className={`db-topbar ${styles.repTopbar}`}>
        <div><span>CENTRAL VIEW</span><strong>Rep Dashboard</strong></div>
        <CrmThemePicker />
      </header>
      <div className={`db-content ${styles.dashboardPage}`} data-dashboard-theme={theme.id}>
        <section data-crm-hero className="crm-workspace-hero db-hero">
          <div><span>SALES DASHBOARD</span><h1>{rep}’s Sales Dashboard</h1></div>
          <div className={styles.heroActions}>
            <Link href={`/lead-creation?${new URLSearchParams({ mode: "rep", rep })}`}>Create Lead</Link>
          </div>
        </section>
        {params.get("workspace") === "calendar" && (dealOrigin === "list" || dealOrigin === "queue") &&
          <Link className={styles.calendarDealReturn} href={"/deals?" + returnDealParams}>← Back to {dealOrigin === "queue" ? "Deal Work Queue" : "Deal Management"}</Link>}
        {params.get("workspace") === "calendar" && (leadOrigin === "list" || leadOrigin === "queue") &&
          <Link className={styles.calendarDealReturn} href={"/rep-leads?" + new URLSearchParams({ rep, view: leadOrigin })}>← Back to Lead Management</Link>}
        <RepWorkspace key={rep} rep={rep} query={params.toString()} />
      </div>
    </section>
  </main>;
}
