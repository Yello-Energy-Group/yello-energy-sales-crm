"use client";

import { Suspense, useEffect, useState } from "react";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import Link from "@/components/review-link";
import { CrmSidebarNav } from "@/components/crm-sidebar-nav";
import { previewRepName } from "@/lib/reactivation";
import "../management-dashboard/dashboard.css";
import { RepWorkspace } from "./rep-workspace";
import styles from "./rep-overview.module.css";

const themes = [
  { id: "projects", label: "Projects · Orange" },
  { id: "systems", label: "Systems · Teal" },
  { id: "admin", label: "Admin · Blue" },
  { id: "company", label: "Company · Gold" },
  { id: "accounts", label: "Accounts · Green" },
] as const;
type Theme = typeof themes[number]["id"];

export default function RepDashboardPage() {
  return <Suspense><RepDashboard /></Suspense>;
}

function RepDashboard() {
  const params = useSearchParams();
  const rep = previewRepName(params.get("rep"));
  const themeKey = `yeg-rep-dashboard-theme:${rep}`;
  const [selectedTheme, setSelectedTheme] = useState<{ key: string; theme: Theme }>();
  const theme = selectedTheme?.key === themeKey ? selectedTheme.theme : "projects";

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(themeKey);
      const match = themes.find(option => option.id === saved);
      if (match) setSelectedTheme({ key: themeKey, theme: match.id });
    } catch {
      // The dashboard remains usable when browser storage is unavailable.
    }
  }, [themeKey]);

  function changeTheme(value: string) {
    const match = themes.find(option => option.id === value);
    if (!match) return;
    setSelectedTheme({ key: themeKey, theme: match.id });
    try { window.localStorage.setItem(themeKey, match.id); } catch { /* Keep the selection for this session. */ }
  }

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
      <div className={`db-content ${styles.dashboardPage}`} data-dashboard-theme={theme}>
        <section className="db-hero">
          <div><span>SALES DASHBOARD</span><h1>{rep}’s Sales Dashboard</h1></div>
          <div className={styles.heroActions}>
            <label className={styles.themePicker}>
              <span>Colour theme</span>
              <select value={theme} onChange={event => changeTheme(event.target.value)}>{themes.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}</select>
            </label>
            <Link href={`/lead-creation?${new URLSearchParams({ mode: "rep", rep })}`}>Create Lead</Link>
          </div>
        </section>
        <RepWorkspace key={rep} rep={rep} query={params.toString()} />
      </div>
    </section>
  </main>;
}
