"use client";

import { Suspense } from "react";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import Link from "@/components/review-link";
import { CrmSidebarNav } from "@/components/crm-sidebar-nav";
import { previewRepName } from "@/lib/reactivation";
import "../management-dashboard/dashboard.css";
import { RepOverview } from "./rep-overview";
import { RepWorkspace } from "./rep-workspace";
import styles from "./rep-overview.module.css";

export default function RepDashboardPage() {
  return <Suspense><RepDashboard /></Suspense>;
}

function RepDashboard() {
  const params = useSearchParams();
  const rep = previewRepName(params.get("rep"));
  const query = params.toString();
  const openWorkspace = params.has("workspace");
  const workspace = <RepWorkspace key={rep} rep={rep} query={query} />;
  const tasksHref = "/rep-dashboard?" + new URLSearchParams({ rep, workspace: "tasks" });

  return <main className="db-app db-rep">
    <aside className="db-sidebar">
      <div className="db-logo"><Image src="/yello-energy-group-logo.jpg" alt="Yello Energy Group" width={529} height={139} priority /></div>
      <CrmSidebarNav active="rep" view="rep" previewRep={rep} />
    </aside>
    <section className="db-workspace">
      <header className="db-topbar">
        <div><span>CENTRAL VIEW</span><strong>Rep Dashboard</strong></div>
        <aside><Link href="/my-access?role=Sales%20Rep">My Access</Link><b>{rep.slice(0, 1)}</b></aside>
      </header>
      <div className="db-content">
        <section className="db-hero">
          <div><span>SALES DASHBOARD</span><h1>{rep}’s Sales Dashboard</h1></div>
          <div className={styles.heroActions}>
            <Link href={tasksHref}>My Workspace</Link>
            <Link href="/lead-creation?mode=rep">Create Lead</Link>
          </div>
        </section>
        {openWorkspace ? workspace : null}
        <RepOverview rep={rep} />
        {openWorkspace ? null : workspace}
      </div>
    </section>
  </main>;
}
