"use client";

import { useRepRequests } from "@/lib/use-rep-requests";
import { crmDateFormatter } from "@/lib/crm-date.mjs";
import { syncMissedLeadContacts } from "@/lib/leads/missed-contact";
import Image from "next/image";
import Link from "@/components/review-link";
import { useEffect, useState } from "react";
import { CrmSidebarNav } from "@/components/crm-sidebar-nav";
import { useReviewAdmission } from "@/lib/hosting/browser-admission";
import { loadCreatedRepLeads, loadRepWorkspace } from "@/lib/leads/rep-workspace-storage";
import { buildNotificationInbox, clientNotificationReference, type InboxViewer, type Notification } from "@/lib/notifications";
import { applyLeadReactivation, loadReactivationEvents, previewRepName } from "@/lib/reactivation";
import { repPersonalWorkChanged } from "@/lib/rep-personal-work";
import base from "../lead-management/lead-management.module.css";
import { readRepDashboard } from "../rep-dashboard/rep-dashboard-data";
import styles from "./rep-notifications.module.css";

const dateTime = crmDateFormatter({ dateStyle: "medium", timeStyle: "short", timeZone: "Australia/Sydney" });
const defaultViewer: InboxViewer = { role: "Sales Rep", rep: "Jack" };

function readKey(viewer: InboxViewer) {
  return `yeg-notifications-read-v1:${viewer.role === "Sales Rep" ? viewer.rep : viewer.role}`;
}

function getRead(viewer: InboxViewer): string[] {
  try {
    const ids: unknown = JSON.parse(window.localStorage.getItem(readKey(viewer)) ?? "[]");
    return Array.isArray(ids) ? ids : [];
  } catch {
    return [];
  }
}

export default function NotificationsPage() {
  const { open: admitSelection } = useReviewAdmission();
  const [viewer, setViewer] = useState<InboxViewer>(defaultViewer);
  const [baseItems, setItems] = useState<Notification[]>([]);
  const [read, setRead] = useState<string[]>([]);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const requests = useRepRequests(loaded && viewer.role === "Sales Rep" ? viewer.rep : undefined);
  const items = [...requests,...baseItems];
  const management = viewer.role !== "Sales Rep";

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("view") === "management") {
      setViewer({ role: params.get("role") === "admin" ? "Administrator" : "Manager" });
    } else {
      setViewer({ role: "Sales Rep", rep: previewRepName(params.get("rep")) });
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    function refresh() {
      setRead(getRead(viewer));
      if (viewer.role === "Sales Rep") {
        setItems(readRepDashboard(viewer.rep).notifications);
        return;
      }
      const created = loadCreatedRepLeads();
      const stored = loadRepWorkspace();
      const assignments = loadReactivationEvents();
      const leads = created
        .map((lead) => applyLeadReactivation({ ...lead, ...stored[lead.id] }, assignments))
        .filter((lead) => lead.id.startsWith("LOCAL-") || lead.contactScheduleSetAt || lead.bookDateTime);
      const now = Date.now();
      setItems(buildNotificationInbox(viewer, leads, created, assignments, syncMissedLeadContacts(leads, new Date(now)).reviews, now));
    }
    refresh();
    const timer = window.setInterval(refresh, 30_000);
    const events = ["storage", "focus", repPersonalWorkChanged, "deal-work-changed"];
    for (const event of events) window.addEventListener(event, refresh);
    return () => {
      window.clearInterval(timer);
      for (const event of events) window.removeEventListener(event, refresh);
    };
  }, [loaded, viewer]);

  function markRead(id: string) {
    const seen = new Set(getRead(viewer));
    seen.add(id);
    const updated = [...seen];
    window.localStorage.setItem(readKey(viewer), JSON.stringify(updated));
    setRead(updated);
  }

  const unreadCount = items.filter((item) => !read.includes(item.id)).length;
  const visible = unreadOnly ? items.filter((item) => !read.includes(item.id)) : items;

  return <main className={base.appShell}>
    <aside className={base.sidebar}>
      <div className={base.logoWrap}><Image src="/yello-energy-group-logo.jpg" alt="Yello Energy Group" width={529} height={139} priority /></div>
      <CrmSidebarNav active={management ? "rep-notifications" : "rep-inbox"} activeClass={base.active} view={management ? "management" : "rep"} previewRep={viewer.role === "Sales Rep" ? viewer.rep : undefined} />
    </aside>
    <section className={base.workspace}><div className={base.content}>
      <section data-crm-hero className={`crm-workspace-hero ${base.hero} ${styles.hero}`}>
        <div><h1>{management ? "System Notifications" : "My Notifications"}</h1><p>{viewer.role === "Sales Rep" ? viewer.rep : viewer.role} · Prototype inbox</p></div>
        <strong className={styles.count}>{unreadCount} unread</strong>
      </section>
      <section className={styles.list}>
        <header className={styles.controls}>
          <h2>Inbox</h2>
          {management && <label>Preview as <select aria-label="Preview as" value={viewer.role} onChange={(event) => {
            const role = event.target.value === "Administrator" ? "Administrator" : "Manager";
            void admitSelection(() => setViewer({ role }));
          }}><option value="Manager">Manager</option><option value="Administrator">Administrator</option></select></label>}
          <label><input type="checkbox" checked={unreadOnly} onChange={(event) => { const checked = event.target.checked; void admitSelection(() => setUnreadOnly(checked)); }} /> Unread only</label>
        </header>
        {visible.length ? visible.map((item) => {
          const unread = !read.includes(item.id);
          const client = clientNotificationReference(item.href);
          return <article key={item.id} className={unread ? styles.action : undefined}>
            <div><strong>{item.title}</strong><time dateTime={item.at}>{dateTime.format(new Date(item.at))}</time></div>
            <p>{item.message}</p>
            {unread ? <button type="button" onClick={() => markRead(item.id)} aria-label={`Mark read · ${item.title}`}>Mark read</button> : <span>Read</span>}
            <Link href={item.href} onClick={() => markRead(item.id)}>Open record →</Link>
            {viewer.role === "Sales Rep" && client && <Link href={"/client-activity?" + new URLSearchParams({
              view: "rep", activity: "system", rep: viewer.rep, ...(client.leadId ? { leadId: client.leadId } : { dealId: client.dealId! }),
            })} onClick={() => markRead(item.id)}>Client System Log →</Link>}
          </article>;
        }) : <p className={styles.empty}>{unreadOnly ? "No unread notifications." : "No notifications yet."}</p>}
      </section>
    </div></section>
  </main>;
}
