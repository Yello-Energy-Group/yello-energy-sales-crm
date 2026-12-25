"use client";
import { useEffect, useState } from "react";
import Link from "@/components/review-link";
import { readDealDraft, workLink, writeDealWork, type DealDashboardDraft } from "@/lib/deal-reminders";
import { repNoteLink, repPersonalWorkChanged, setRepNoteDone } from "@/lib/rep-personal-work";
import { RepCommissionsPanel } from "../rep-commissions/rep-commissions-panel";
import { DealAction } from "./deal-action";
import { RepCalendar } from "./rep-calendar";
import { RepOverview } from "./rep-overview";
import { readRepDashboard, type DashboardNote, type DashboardTask, type RepDashboardData } from "./rep-dashboard-data";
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

function taskMatches(task: DashboardTask, filter: string, now: number) {
  if (filter === "Completed") return task.done;
  if (task.done) return false;
  const due = Date.parse(task.due ?? "");
  if (!Number.isFinite(due)) return filter === "Assigned to me";
  if (filter === "My Day") return dayKey(new Date(due)) <= dayKey(new Date(now));
  if (filter === "Overdue") return due < now;
  if (filter === "Upcoming") return due > now;
  return true;
}

function noteMatches(note: DashboardNote, filter: string) {
  return filter !== "Private notes" || note.private;
}

export function RepWorkspace({rep, query}: {rep: string; query: string}) {
  const params = new URLSearchParams(query);
  const tab = tabFor(query);
  const calendarDate = params.get("date") ?? undefined;
  const [filter, setFilter] = useState(tab === "Notes" ? "All notes" : "Assigned to me");
  const [search, setSearch] = useState("");
  const [searchDraft, setSearchDraft] = useState("");
  const [snapshot, setSnapshot] = useState<RepDashboardData>();
  const [taskError, setTaskError] = useState("");
  const [origin, setOrigin] = useState<{draft:DealDashboardDraft; token:string; mode:string} | null>(null);
  useEffect(() => {
    const params = new URLSearchParams(query);
    const destination = params.get("workspace");
    const token = params.get("draft");
    const draft = readDealDraft(token);
    const draftMode = params.get("draftWorkspace") ?? destination;
    const nextOrigin = token && draft?.rep === rep && draft.dealId === params.get("dealId") && draftMode && ["calendar","notes","reminders"].includes(draftMode) ? {draft,token,mode:draftMode} : null;
    const noteSearch = tab === "Notes" ? params.get("client") || "" : "";
    setOrigin(nextOrigin);
    setFilter(tab === "Notes" ? "All notes" : "Assigned to me");
    setSearch(noteSearch);
    setSearchDraft(noteSearch);
    setTaskError("");
    const frame = destination ? requestAnimationFrame(() => {
      const target = nextOrigin && nextOrigin.mode === destination ? "deal-action"
        : destination === "notifications" && params.get("section") === "approvals" ? "rep-deal-approvals"
        : "rep-" + destination;
      (document.getElementById(target) || document.getElementById("rep-workspace"))?.scrollIntoView({block:"center"});
    }) : undefined;
    return () => { if (frame !== undefined) cancelAnimationFrame(frame); };
  }, [rep, query, tab]);
  useEffect(() => {
    const refresh = () => setSnapshot(readRepDashboard(rep));
    refresh();
    const timer = window.setInterval(refresh, 15000);
    const events = ["storage", "focus", "deal-work-changed", repPersonalWorkChanged];
    for (const event of events) window.addEventListener(event, refresh);
    return () => {
      clearInterval(timer);
      for (const event of events) window.removeEventListener(event, refresh);
    };
  }, [rep]);
  const openedFromDeal = origin?.mode === params.get("workspace");
  const now = snapshot?.now ?? 0;
  const tasks = snapshot?.tasks ?? [];
  const notes = (snapshot?.notes ?? []).filter(note => !openedFromDeal || note.dealId === origin?.draft.dealId);
  const inbox = "/rep-notifications?rep=" + encodeURIComponent(rep);
  const matches = (text: string) => text.toLowerCase().includes(search.trim().toLowerCase());
  const visibleTasks = tasks.filter(task => taskMatches(task, filter, now) && matches(task.title + " " + task.subtitle));
  const visibleNotes = notes.filter(note => noteMatches(note, filter) && matches(note.title + " " + note.subtitle));
  const upcoming = (snapshot?.work ?? []).filter(r => r.reminder && !r.done).sort((a,b) => a.reminder!.localeCompare(b.reminder!));
  function select(next: typeof tabs[number]) {
    if (tab === next.view) return;
    const nextParams = new URLSearchParams(query);
    if (origin) nextParams.set("draftWorkspace", origin.mode);
    if (next.key === "dashboard") nextParams.delete("workspace");
    else nextParams.set("workspace", next.key);
    for (const key of ["section", "date", "client"]) nextParams.delete(key);
    const searchParams = nextParams.toString();
    window.history.pushState(null, "", "/rep-dashboard" + (searchParams ? "?" + searchParams : ""));
  }
  function toggleTask(task: DashboardTask) {
    const completion = task.completion;
    if (!completion) return;
    setTaskError("");
    try {
      const done = !task.done;
      if (completion.kind === "personal") setRepNoteDone(rep, completion.id, done);
      else {
        const item = completion.item;
        writeDealWork({ ...item, done, changes: [...(item.changes ?? []), { at: new Date().toISOString(), done }] });
      }
    } catch { setTaskError("Could not update this task."); }
  }
  return <div id="rep-workspace">
    <nav className={styles.tabs} aria-label="Workspace views">{tabs.map(t => <button key={t.key} type="button" aria-pressed={t.view===tab} onClick={() => select(t)}>{t.label}</button>)}</nav>
    {origin && <div id="deal-action" className={styles.workspace} hidden={!openedFromDeal}><DealAction key={origin.token} {...origin} /></div>}
    {tab === "Dashboard" ? <RepOverview rep={rep} demo={params.get("demo") === "1"} snapshot={snapshot} /> : tab === "Commissions" ? <RepCommissionsPanel currentRep={rep} deals={snapshot?.deals} /> : <section className={styles.workspace} aria-label="My workspace">
    <h2>{tabs.find(item => item.view === tab)?.label ?? "Reminders"}</h2>
    {tab === "Overview" || tab === "Calendar" ? <div className={styles.calendarWorkspace}>
      <div id="rep-calendar"><RepCalendar key={calendarDate ?? "today"} now={now} rows={snapshot?.meetings ?? []} initialDay={calendarDate} /></div>
      {tab === "Overview" && <section id="rep-reminders"><h3>Reminders</h3>{upcoming.map(r => <article key={r.id}><div><Link href={workLink(r)}>{r.client}</Link><p>{displayDate(r.reminder!) + " · " + r.action}</p></div></article>)}{!upcoming.length && <p>No deal reminders set.</p>}</section>}
    </div> : tab === "Notifications" ? <>
      <section id="rep-notifications"><h3>System notifications</h3><Link href={inbox}>Open inbox →</Link>
        {snapshot?.notifications.map(item => <article key={item.id}><div><Link href={item.href}>{item.title}</Link><p>{item.message} · {displayDate(item.at)}</p></div></article>)}
        {snapshot && !snapshot.notifications.length && <p>No system notifications.</p>}
      </section>
      <section id="rep-deal-approvals" className={styles.dealApprovals}><h3>Deal reviews</h3>
        {snapshot?.approvals.map(item => <article key={item.id}><div><Link href={item.href}>{item.title}</Link><p>{item.subtitle}</p></div></article>)}
        {snapshot && !snapshot.approvals.length && <p>No deals are awaiting a No Response review.</p>}
      </section>
    </> :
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
          <Link href={repNoteLink(rep, undefined, tab === "Tasks" ? "Task" : undefined)}>{tab === "Notes" ? "Add a note" : "Add a task or reminder"} →</Link>
        </header>
        <div className={styles.deskBody}>
          <form className={styles.deskSearch} onSubmit={event => { event.preventDefault(); setSearch(searchDraft); }}>
            <input type="search" aria-label={`Search ${tab}`} placeholder={`Search ${tab.toLowerCase()}…`} value={searchDraft} onChange={event => setSearchDraft(event.target.value)} />
            <button type="submit">Submit</button>
            <button type="button" onClick={() => { setSearchDraft(""); setSearch(""); }}>Clear</button>
          </form>
          {taskError && <p role="alert">{taskError}</p>}
          {tab === "Notes" ? visibleNotes.length ? <ul className={styles.noteCards}>{visibleNotes.map(note => <li key={note.id} data-private={note.private || undefined}>
            <Link href={note.href}><strong>{note.title}</strong></Link>
            <p>{note.subtitle}</p><footer>{note.private ? "Private · " : ""}{displayDate(note.at)}</footer>
          </li>)}</ul> : <p className={styles.emptyDesk}>No matching notes.</p> :
          visibleTasks.length ? <ul className={styles.taskList}>{visibleTasks.map(task => <li key={task.id} data-done={task.done || undefined}>
            {task.completion ? <input type="checkbox" checked={task.done} aria-label={(task.done ? "Reopen " : "Complete ") + task.title} onChange={() => toggleTask(task)} /> : <span aria-hidden="true" />}
            <Link href={task.href}><strong>{task.title}</strong><span>{task.subtitle}</span></Link>
            {task.due && <time dateTime={task.due}>{displayDate(task.due)}</time>}
          </li>)}</ul> : <p className={styles.emptyDesk}>No matching tasks.</p>}
        </div>
      </div>
    </div>}
    </section>}
  </div>;
}
