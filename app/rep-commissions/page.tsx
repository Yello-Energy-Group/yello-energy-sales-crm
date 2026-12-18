"use client";
import Image from "next/image";
import { CrmSidebarNav } from "@/components/crm-sidebar-nav";
import { RepCommissionsPanel } from "./rep-commissions-panel";
import base from "../commissions/commissions.module.css";

export default function RepCommissionsPage() {
  return <main className={base.app}>
    <aside className={base.sidebar}>
      <div className={base.logo}><Image src="/yello-energy-group-logo.jpg" alt="Yello Energy Group" width={529} height={139} priority /></div>
      <CrmSidebarNav active="commissions" view="rep" />
    </aside>
    <section className={base.workspace}>
      <RepCommissionsPanel currentRep="Jack" />
    </section>
  </main>;
}
