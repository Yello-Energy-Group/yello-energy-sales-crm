"use client";
import { useEffect, useState } from "react";
import Link from "@/components/review-link";
import { dealWork, dueDealReminders, workLink, writeDealWork, type DealWorkItem } from "@/lib/deal-reminders";
import type { Notification } from "@/lib/notifications";
import { RepCommissionsPanel } from "../rep-commissions/rep-commissions-panel";
import { DealAction } from "./deal-action";
import { RepCalendar } from "./rep-calendar";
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
const displayDate = (value: string) => Number.isFinite(Date.parse(value))
  ? new Date(value).toLocaleString("en-AU", { dateStyle: "medium", timeStyle: "short", timeZone: "Australia/Sydney" })
  : "Date not recorded";
const dayKey = (date: Date) => date.toLocaleDateString("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: "Australia/Sydney" });
const taskDate = new Intl.DateTimeFormat("en-AU", { weekday: "long", day: "numeric", month: "long", timeZone: "Australia/Sydney" });
const taskFilters = ["My Day", "Overdue", "Upcoming", "Assigned to me", "Completed"];
const noteFilters = ["All notes", "Private notes"];

function taskMatches(task: DealWorkItem, filter: string, now: number) {
  if (filter === "Completed") return Boolean(task.done);
  if (task.done) return false;
  const due = Date.parse(task.reminder || task.calendar || "");
  if (!Number.isFinite(due)) return filter === "Assigned to me";
  if (filter === "My Day") return dayKey(new Date(due)) <= dayKey(new Date(now));
  if (filter === "Overdue") return due < now;
  if (filter === "Upcoming") return due > now;
  return true;
}

function noteMatches(note: DealWorkItem, filter: string) {
  return filter !== "Private notes" || note.type === "Private Rep Note";
}

export function RepWorkspace({rep, query}: {rep: string; query: string}) {
  const [tab, setTab] = useState<WorkspaceTab>(() => tabFor(query));
  const [filter, setFilter] = useState("Assigned to me");
  const [search, setSearch] = useState("");
  const [rows, setRows] = useState<DealWorkItem[]>([]);
  const [alerts, setAlerts] = useState<Notification[]>([]);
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
  const visibleTasks = tasks.filter(task => taskMatches(task, filter, now) && matches([task.client, task.note, task.action].join(" ")));
  const visibleNotes = notes.filter(note => noteMatches(note, filter) && matches([note.client, note.note, note.action].join(" ")));
  const upcoming = rows.filter(r => r.reminder && !r.done).sort((a,b) => a.reminder!.localeCompare(b.reminder!));
  function select(view: typeof tabs[number]["view"]) { setTab(view); setSearch(""); setFilter(view === "Notes" ? "All notes" : "Assigned to me"); }
  function toggleTask(task: DealWorkItem) {
    const done = !task.done;
    writeDealWork({ ...task, done, changes: [...(task.changes ?? []), { at: new Date().toISOString(), done }] });
  }
  return <div id="rep-workspace">
    <nav className={styles.tabs} aria-label="Workspace views">{tabs.map(t => <button key={t.key} type="button" aria-pressed={t.view===tab} onClick={() => select(t.view)}>{t.label}</button>)}</nav>
    {origin && <div id="deal-action" className={styles.workspace} hidden={tab === "Dashboard"}><DealAction {...origin} /></div>}
    {tab === "Dashboard" ? <RepOverview rep={rep} demo={new URLSearchParams(query).get("demo") === "1"} /> : tab === "Commissions" ? <RepCommissionsPanel currentRep={rep} /> : <section className={styles.workspace} aria-label="My workspace">
    <h2>{tabs.find(item => item.view === tab)?.label ?? "Reminders"}</h2>
    {tab === "Overview" || tab === "Calendar" ? <div className={styles.calendarWorkspace}>
      <div id="rep-calendar"><RepCalendar now={now} rows={rows} /></div>
      {tab === "Overview" && <section id="rep-reminders"><h3>Reminders</h3>{upcoming.map(r => <article key={r.id}><div><Link href={workLink(r)}>{r.client}</Link><p>{displayDate(r.reminder!) + " · " + r.action}</p></div></article>)}{!upcoming.length && <p>No deal reminders set.</p>}</section>}
    </div> : tab === "Notifications" ? <section><h3>Due reminders</h3><Link href={inbox}>Open all notifications →</Link>
      {alerts.map(a => <article key={a.id}><div><Link href={a.href}>{a.title}</Link><p>{a.message} · {displayDate(a.at)}</p></div></article>)}{!alerts.length && <p>No reminders due.</p>}</section> :
    <div className={styles.desk} id={tab === "Notes" ? "rep-notes" : undefined}>
      <aside className={styles.deskRail} aria-label={tab + " filters"}>
        <strong>{tab === "Notes" ? "Notebook" : "Planner"}</strong>
        {(tab === "Notes" ? noteFilters : taskFilters).map(name => {
          const total = tab === "Notes" ? notes.filter(note => noteMatches(note, name)).length : tasks.filter(task => taskMatches(task, name, now)).length;
          return <button key={name} type="button" aria-pressed={filter === name} onClick={() => setFilter(name)}><span>{name}</span><small>{total}</small></button>;
        })}
      </aside>
      <div className={styles.deskCanvas}>
        <header className={styles.deskHeading}><div><h3>{filter}</h3>{tab === "Tasks" && now > 0 && <span>{taskDate.format(now)}</span>}</div>
          {tab === "Notes" && <Link href="/rep-notes">Open Rep Notes →</Link>}
        </header>
        <div className={styles.deskBody}>
          <input type="search" aria-label={`Search ${tab}`} placeholder={`Search ${tab.toLowerCase()}…`} value={search} onChange={event => setSearch(event.target.value)} />
          {tab === "Notes" ? visibleNotes.length ? <ul className={styles.noteCards}>{visibleNotes.map(note => <li key={note.id} data-private={note.type === "Private Rep Note" || undefined}>
            <Link href={workLink(note)}><strong>{note.client}</strong></Link>
            <p>{note.note}</p><footer>{note.type === "Private Rep Note" ? "Private · " : ""}{displayDate(note.created)}</footer>
          </li>)}</ul> : <p className={styles.emptyDesk}>No matching notes.</p> :
          visibleTasks.length ? <ul className={styles.taskList}>{visibleTasks.map(task => <li key={task.id} data-done={task.done || undefined}>
            <input type="checkbox" checked={Boolean(task.done)} aria-label={(task.done ? "Reopen " : "Complete ") + task.action} onChange={() => toggleTask(task)} />
            <Link href={workLink(task)}><strong>{task.action}</strong><span>{task.client}</span></Link>
            {(task.reminder || task.calendar) && <time dateTime={task.reminder || task.calendar}>{displayDate(task.reminder || task.calendar!)}</time>}
          </li>)}</ul> : <p className={styles.emptyDesk}>No matching tasks.</p>}
        </div>
      </div>
    </div>}
    </section>}
  </div>;
}
