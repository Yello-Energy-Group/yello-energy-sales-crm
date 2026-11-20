"use client";

import Image from "next/image";
import Link from "next/link";
import { leadPilotEnabled } from "@/lib/leads/pilot/mode";
import { useEffect, useState } from "react";
import { CrmSidebarNav } from "@/components/crm-sidebar-nav";
import { loadMissedContactReviews, MissedContactReview } from "@/lib/leads/rep-workspace-storage";
import base from "../lead-management/lead-management.module.css";
import styles from "./rep-notifications.module.css";

const signedInRep = "Jack";
const dateTime = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Australia/Sydney" });

export default function RepNotificationsPage() {
  const [items, setItems] = useState<MissedContactReview[]>([]);
  useEffect(() => { setItems(loadMissedContactReviews().filter((item) => item.leadOwner === signedInRep).sort((a, b) => Date.parse(b.detectedAt) - Date.parse(a.detectedAt))); }, []);
  const needReason = items.filter((item) => item.status === "Reason needed").length;
  return <main className={base.appShell}>
    <aside className={base.sidebar}><div className={base.logoWrap}><Image src="/yello-energy-group-logo.jpg" alt="Yello Energy Group" width={529} height={139} priority /></div><CrmSidebarNav active="rep-notifications" activeClass={base.active} view="rep" /><div className={base.userCard}><b>JR</b><div><strong>Jack</strong><span>Sales Representative</span></div></div></aside>
    <section className={base.workspace}><div className={base.content}>
      <div className={base.breadcrumb}>Communication <b>›</b> My Notifications</div>
      <section className={`${base.hero} ${styles.hero}`}><div><span className={base.kicker}>MY NOTIFICATIONS</span><h1>Know What Needs Attention.</h1><p>Contact time alerts stay linked to the client lead and its management review.</p></div><strong className={styles.count}>{needReason} ACTIONS</strong></section>
      <section className={styles.list}><header><span>CONTACT TIME ALERTS</span><h2>Latest first</h2></header>{items.length ? items.map((item) => <article key={item.id} className={item.status === "Reason needed" ? styles.action : ""}><div><strong>Missed contact time · {item.clientName}</strong><time>Detected {dateTime.format(new Date(item.detectedAt))}</time></div><p>Contact was due {dateTime.format(new Date(item.dueAt))}.</p><span>{item.status}</span>{!leadPilotEnabled && <Link href={`/rep-leads?leadId=${encodeURIComponent(item.leadId)}`}>Open lead →</Link>}</article>) : <p className={styles.empty}>No contact time alerts. New missed times will appear here automatically.</p>}</section>
    </div></section>
  </main>;
}
