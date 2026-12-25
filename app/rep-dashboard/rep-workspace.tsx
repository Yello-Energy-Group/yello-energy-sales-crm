"use client";
import { useEffect, useState } from "react";
import Link from "@/components/review-link";
import { dealWork, dueDealReminders, workLink, writeDealWork, type DealWorkItem } from "@/lib/deal-reminders";
import type { Notification } from "@/lib/notifications";
import { RepCommissionsPanel } from "../rep-commissions/rep-commissions-panel";
import { DealAction } from "./deal-action";
import { RepOverview } from "./rep-overview";
import { readDealDraft, type DealDashboardDraft } from "@/lib/deal-reminders";
import styles from "./rep-workspace.module.css";

const tabs = [
  { key: "dashboard", label: "Dashboard", view: "Dashboard" },
  { key: "tasks", label: "My Tasks", view: "Tasks" },
  { key: "notes", label: "Notes", view: "Notes" },
  { key: "notifications", label: "Notifications", view: "Notifications" },
  { key: "calendar", label: "Calendar", view: "Calendar" },
  { key: "comms", label: "Comms", view: "Commissions" },
] as const;
type WorkspaceTab = typeof tabs[number]["view"] | "Overview";
function tabFor(query: string): WorkspaceTab {
  const destination = new URLSearchParams(query).get("workspace");
  return destination === "reminders" ? "Overview" : tabs.find(({ key }) => key === destination)?.view ?? "Dashboard";
}
const displayDate = (value: string) => new Date(value).toLocaleString("en-AU", { dateStyle: "medium", timeStyle: "short" });
const dayKey = (date: Date) => date.toLocaleDateString("en-CA", { year:"numeric", month:"2-digit", day:"2-digit" });

export function RepWorkspace({rep, query}: {rep: string; query: string}) {
  const [tab, setTab] = useState<WorkspaceTab>(() => tabFor(query));
  const [filter, setFilter] = useState("Assigned to me");
  const [search, setSearch] = useState("");
  const [rows, setRows] = useState<DealWorkItem[]>([]);
  const [alerts, setAlerts] = useState<Notification[]>([]);
  const [selectedDay, setDay] = useState("");
  const [origin, setOrigin] = useState<{draft:DealDashboardDraft; token:string; mode:string} | null>(null);
  const [now, setNow] = useState(0);
  useEffect(() => {
    const params = new URLSearchParams(query);
    const destination = params.get("workspace");
    const token = params.get("draft");
    const draft = readDealDraft(token);
    const nextTab = tabFor(query);
    const nextOrigin = token && draft?.rep === rep && draft.dealId === params.get("dealId") && destination && ["calendar","notes","reminders"].includes(destination) ? {draft,token,mode:destination} : null;
    setOrigin(nextOrigin);
    setTab(nextTab);
    setFilter(nextTab === "Notes" ? "All notes" : "Assigned to me");
    setSearch(nextTab === "Notes" ? params.get("client") || "" : "");
    const frame = destination ? requestAnimationFrame(() => {
      const target = nextOrigin ? "deal-action" : "rep-" + destination;
      (document.getElementById(target) || document.getElementById("rep-workspace"))?.scrollIntoView({block:"center"});
    }) : undefined;
    return () => { if (frame !== undefined) cancelAnimationFrame(frame); };
  }, [rep, query]);
  useEffect(() => {
    const refresh = () => {
      const time = Date.now();
      setNow(time); setRows(dealWork(rep)); setAlerts(dueDealReminders(rep,time));
    };
    refresh();
    const timer = window.setInterval(refresh, 15000);
    window.addEventListener("storage", refresh); window.addEventListener("focus", refresh);
    window.addEventListener("deal-work-changed", refresh);
    return () => { clearInterval(timer); window.removeEventListener("storage", refresh); window.removeEventListener("focus", refresh); window.removeEventListener("deal-work-changed", refresh); };
  }, [rep]);
  const tasks = rows.filter(r => r.action);
  const notes = rows.filter(r => r.note && (!origin || r.dealId === origin.draft.dealId));
  const inbox = "/rep-notifications?rep=" + encodeURIComponent(rep);
  const matches = (text: string) => text.toLowerCase().includes(search.trim().toLowerCase());
  const visible = (tab === "Notes" ? notes : tasks).filter(r => matches([r.client,r.note,r.action].join(" "))).filter(r => {
    if (tab === "Notes") return filter !== "Private notes" || r.type === "Private Rep Note";
    if (filter === "Completed") return r.done;
    if (r.done) return false;
    const at = r.reminder || r.calendar;
    if (filter === "My Day") return at && dayKey(new Date(at)) <= dayKey(new Date(now));
    if (filter === "Upcoming") return at && Date.parse(at) > now;
    if (filter === "Overdue") return at && Date.parse(at) < now;
    return true;
  });
  const events = rows.filter(r => r.calendar && (!selectedDay || dayKey(new Date(r.calendar)) === selectedDay)).sort((a,b) => a.calendar!.localeCompare(b.calendar!));
  const upcoming = rows.filter(r => r.reminder && !r.done).sort((a,b) => a.reminder!.localeCompare(b.reminder!));
  function select(view: typeof tabs[number]["view"]) { setTab(view); setSearch(""); setFilter(view === "Notes" ? "All notes" : "Assigned to me"); }
  function row(r: DealWorkItem, detail: string) {
    return <article key={r.id}><div><Link href={workLink(r)}>{r.client}</Link><p>{detail}</p></div>
      {tab === "Tasks" && <button onClick={() => writeDealWork({...r,done:!r.done,changes:[...(r.changes || []),{at:new Date().toISOString(),done:!r.done}]})}>{r.done ? "Reopen" : "Complete"}</button>}</article>;
  }
  return <div id="rep-workspace">
    <nav className={styles.tabs} aria-label="Workspace views">{tabs.map(t => <button key={t.key} type="button" aria-pressed={t.view===tab} onClick={() => select(t.view)}>{t.label}</button>)}</nav>
    {origin && <div id="deal-action" className={styles.workspace} hidden={tab === "Dashboard"}><DealAction {...origin} /></div>}
    {tab === "Dashboard" ? <RepOverview rep={rep} /> : tab === "Commissions" ? <RepCommissionsPanel currentRep={rep} /> : <section className={styles.workspace} aria-label="My workspace">
    <h2>{tabs.find(item => item.view === tab)?.label ?? "Reminders"}</h2>
    {tab === "Overview" || tab === "Calendar" ? <div className={tab === "Overview" ? styles.overview : undefined}>
      <section id="rep-calendar"><h3>Calendar</h3><label>Show date <input type="date" value={selectedDay} onChange={e=>setDay(e.target.value)} /></label>
        {events.map(r => row(r,displayDate(r.calendar!)+" · "+r.action))}{!events.length && <p>No deal events scheduled{selectedDay ? " for this date" : ""}.</p>}</section>
      {tab === "Overview" && <section id="rep-reminders"><h3>Reminders</h3>{upcoming.map(r => row(r,displayDate(r.reminder!)+" · "+r.action))}{!upcoming.length && <p>No deal reminders set.</p>}</section>}
    </div> : tab === "Notifications" ? <section><h3>Due reminders</h3><Link href={inbox}>Open all notifications →</Link>
      {alerts.map(a => <article key={a.id}><div><Link href={a.href}>{a.title}</Link><p>{a.message} · {displayDate(a.at)}</p></div></article>)}{!alerts.length && <p>No reminders due.</p>}</section> :
    <div className={styles.desk} id={tab === "Notes" ? "rep-notes" : undefined}><aside>{(tab === "Tasks" ? ["My Day","Overdue","Upcoming","Assigned to me","Completed"] : ["All notes","Private notes"]).map(f => <button key={f} aria-pressed={filter===f} onClick={()=>setFilter(f)}>{f}</button>)}</aside>
      <section><h3>{filter}</h3>{tab === "Notes" && <Link href="/rep-notes">Open Rep Notes →</Link>}<input type="search" aria-label={`Search ${tab}`} placeholder={`Search ${tab.toLowerCase()}…`} value={search} onChange={e=>setSearch(e.target.value)} />
        {visible.map(r => row(r,tab === "Notes" ? r.note : r.action))}{!visible.length && <p>No matching {tab.toLowerCase()}.</p>}</section></div>}
    </section>}
  </div>;
}
