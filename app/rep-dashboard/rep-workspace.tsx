"use client";
import { useRepRequests } from "@/lib/use-rep-requests";
import { crmDateFormatter } from "@/lib/crm-date.mjs";
import { useEffect, useState } from "react";
import Link from "@/components/review-link";
import { readDealDraft, workLink, writeDealWork, type DealDashboardDraft } from "@/lib/deal-reminders";
import { noteSections, parseNoteSection, repNoteLink, repPersonalWorkChanged, setRepNoteDone, setRepNoteImportant, type NoteSection } from "@/lib/rep-personal-work";
import { RepCommissionsPanel } from "../rep-commissions/rep-commissions-panel";
import { DealAction } from "./deal-action";
import { MeetingReminderLog } from "./meeting-reminder-log";
import { RepCalendar } from "./rep-calendar";
import { RepOverview } from "./rep-overview";
import { readRepDashboard, type DashboardNote, type DashboardTask, type RepDashboardData } from "./rep-dashboard-data";
import styles from "./rep-workspace.module.css";

const tabs = [
  { key: "dashboard", label: "Dashboard", view: "Dashboard" },
  { key: "tasks", label: "My Tasks", view: "Tasks" },
  { key: "notes", label: "Notes", view: "Notes" },
  { key: "reminders", label: "Reminders", view: "Reminders" },
  { key: "notifications", label: "Notifications", view: "Notifications" },
  { key: "calendar", label: "Calendar", view: "Calendar" },
  { key: "comms", label: "Comms", view: "Commissions" },
] as const;
type WorkspaceTab = typeof tabs[number]["view"];
function tabFor(query: string): WorkspaceTab {
  const destination = new URLSearchParams(query).get("workspace");
  return tabs.find(({ key }) => key === destination)?.view ?? "Dashboard";
}
const workspaceDateTime = crmDateFormatter({ dateStyle: "medium", timeStyle: "short", timeZone: "Australia/Sydney" });
const displayDate = (value: string) => Number.isFinite(Date.parse(value))
  ? workspaceDateTime.format(new Date(value))
  : "Date not recorded";
const dayKey = (date: Date) => date.toLocaleDateString("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: "Australia/Sydney" });
const taskDate = crmDateFormatter({ weekday: "long", day: "numeric", month: "short", timeZone: "Australia/Sydney" });
const taskFilters = ["My Day", "Overdue", "Upcoming", "Assigned to me", "Completed"];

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

function noteMatches(note: DashboardNote, section: NoteSection) {
  if (section === "deals") return Boolean(note.dealId);
  if (section === "important") return !note.dealId && Boolean(note.important);
  return section === "random" && !note.dealId && !note.important;
}

export function RepWorkspace({rep, query}: {rep: string; query: string}) {
  const params = new URLSearchParams(query);
  const tab = tabFor(query);
  const calendarDate = params.get("date") ?? undefined;
  const [filter, setFilter] = useState("Assigned to me");
  const [search, setSearch] = useState("");
  const [searchDraft, setSearchDraft] = useState("");
  const [baseSnapshot, setSnapshot] = useState<RepDashboardData>();
  const requests = useRepRequests(rep);
  const snapshot = baseSnapshot && {...baseSnapshot, notifications:[...requests,...baseSnapshot.notifications]};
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
    setFilter("Assigned to me");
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
  const nextMeetingReminder = snapshot?.meetingReminders.scheduled[0]?.at;
  useEffect(() => {
    if (!nextMeetingReminder) return;
    const delay = Date.parse(nextMeetingReminder) - Date.now();
    if (delay > 15_000) return;
    const timer = window.setTimeout(() => setSnapshot(readRepDashboard(rep)), Math.max(0, delay));
    return () => window.clearTimeout(timer);
  }, [nextMeetingReminder, rep, snapshot?.now]);
  const openedFromDeal = origin?.mode === params.get("workspace");
  const now = snapshot?.now ?? 0;
  const tasks = snapshot?.tasks ?? [];
  const notes = snapshot?.notes ?? [];
  const noteSection = parseNoteSection(params.get("noteSection")) ?? (params.has("dealId") || params.has("client") ? "deals" : "random");
  const activeNoteSection = noteSections.find(section => section.id === noteSection)!;
  const notesView = tab === "Notes";
  const taskView = !notesView || noteSection === "planner" || noteSection === "reminders";
  const inNoteTaskSection = (task: DashboardTask, section: NoteSection) => section === "reminders" ? task.reminder : section === "planner" && !task.reminder;
  const inbox = "/rep-notifications?rep=" + encodeURIComponent(rep);
  const matches = (text: string) => text.toLowerCase().includes(search.trim().toLowerCase());
  const visibleTasks = tasks.filter(task => (notesView ? inNoteTaskSection(task, noteSection) : taskMatches(task, filter, now)) && matches(task.title + " " + task.subtitle));
  const visibleNotes = notes.filter(note => noteMatches(note, noteSection) && (!openedFromDeal || note.dealId === origin?.draft.dealId) && matches(note.title + " " + note.subtitle));
  const noteAction = noteSection === "deals"
    ? { href: "/deals?" + new URLSearchParams({ rep }), label: "Open Deals" }
    : noteSection === "reminders"
      ? { href: repNoteLink(rep, undefined, "Reminder", noteSection), label: "Add a reminder" }
      : noteSection === "planner"
        ? { href: repNoteLink(rep, undefined, "Task", noteSection), label: "Add a task" }
        : { href: repNoteLink(rep, undefined, "Note", noteSection), label: "Add a note" };
  const upcoming = (snapshot?.work ?? []).filter(r => r.reminder && !r.done).sort((a,b) => a.reminder!.localeCompare(b.reminder!));
  function select(next: typeof tabs[number]) {
    if (tab === next.view) return;
    const nextParams = new URLSearchParams(query);
    if (origin) nextParams.set("draftWorkspace", origin.mode);
    if (next.key === "dashboard") nextParams.delete("workspace");
    else nextParams.set("workspace", next.key);
    for (const key of ["section", "date", "client", "noteSection"]) nextParams.delete(key);
    const searchParams = nextParams.toString();
    window.history.pushState(null, "", "/rep-dashboard" + (searchParams ? "?" + searchParams : ""));
  }
  function selectNoteSection(section: NoteSection) {
    if (section === noteSection) return;
    const next = new URLSearchParams(query);
    next.set("noteSection", section);
    next.delete("client");
    window.history.pushState(null, "", "/rep-dashboard?" + next);
  }

  function toggleImportant(note: DashboardNote) {
    if (!note.personalId) return;
    setTaskError("");
    try { setRepNoteImportant(rep, note.personalId, !note.important); }
    catch { setTaskError("Could not update the note."); }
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
    {tab === "Dashboard" ? <RepOverview rep={rep} snapshot={snapshot} /> : tab === "Commissions" ? <RepCommissionsPanel currentRep={rep} deals={snapshot?.deals} /> : <section className={styles.workspace} aria-label="My workspace">
    <h2>{tabs.find(item => item.view === tab)?.label ?? "Reminders"}</h2>
    {tab === "Calendar" ? <div className={styles.calendarWorkspace}>
      <div id="rep-calendar"><RepCalendar key={calendarDate ?? "today"} now={now} rows={snapshot?.meetings ?? []} initialDay={calendarDate} /></div>
      {snapshot && <MeetingReminderLog scheduled={snapshot.meetingReminders.scheduled} posted={snapshot.meetingReminders.posted} />}
    </div> : tab === "Reminders" ? <section id="rep-reminders"><h3>Deal reminders</h3>{upcoming.map(r => <article key={r.id}><div><Link href={workLink(r)}>{r.client}</Link><p>{displayDate(r.reminder!) + " · " + r.action}</p></div></article>)}{!upcoming.length && <p>No deal reminders set.</p>}</section> : tab === "Notifications" ? <>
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
        {notesView ? noteSections.map(section => {
          const total = tasks.filter(task => !task.done && inNoteTaskSection(task, section.id)).length +
            notes.filter(note => noteMatches(note, section.id)).length;
          return <button key={section.id} type="button" aria-pressed={noteSection === section.id} onClick={() => selectNoteSection(section.id)}><span>{section.label}</span><small>{total}</small></button>;
        }) : taskFilters.map(name => {
          const total = tasks.filter(task => taskMatches(task, name, now)).length;
          return <button key={name} type="button" aria-pressed={filter === name} onClick={() => setFilter(name)}><span>{name}</span><small>{total}</small></button>;
        })}
      </aside>
      <div className={styles.deskCanvas}>
        <header className={styles.deskHeading}><div><h3>{notesView ? activeNoteSection.label : filter}</h3>{(tab === "Tasks" || noteSection === "planner") && now > 0 && <span>{taskDate.format(now)}</span>}</div>
          <Link href={notesView ? noteAction.href : repNoteLink(rep, undefined, "Task")}>{notesView ? noteAction.label : "Add a task or reminder"} →</Link>
        </header>
        <div className={styles.deskBody}>
          <form className={styles.deskSearch} onSubmit={event => { event.preventDefault(); setSearch(searchDraft); }}>
            <input type="search" aria-label={`Search ${tab}`} placeholder={`Search ${tab.toLowerCase()}…`} value={searchDraft} onChange={event => setSearchDraft(event.target.value)} />
            <button type="submit">Submit</button>
            <button type="button" onClick={() => { setSearchDraft(""); setSearch(""); }}>Clear</button>
          </form>
          {taskError && <p role="alert">{taskError}</p>}
          {!taskView ? visibleNotes.length ? <ul className={styles.noteCards}>{visibleNotes.map(note => <li key={note.id} data-private={note.private || undefined}>
            <Link href={note.href}><strong>{note.title}</strong></Link>
            <p>{note.subtitle}</p><footer>{note.private ? "Private · " : ""}{displayDate(note.at)}</footer>
            {note.personalId && <button type="button" className={styles.noteImportance} onClick={() => toggleImportant(note)}>{note.important ? "Move to Random Notes" : "Mark important"}</button>}
          </li>)}</ul> : <p className={styles.emptyDesk}>No matching notes.</p> :
          visibleTasks.length ? <ul className={styles.taskList}>{visibleTasks.map(task => <li key={task.id} data-done={task.done || undefined}>
            {task.completion ? <input type="checkbox" checked={task.done} aria-label={(task.done ? "Reopen " : "Complete ") + task.title} onChange={() => toggleTask(task)} /> : <span aria-hidden="true" />}
            <Link href={task.href}><strong>{task.title}</strong><span>{task.subtitle}</span></Link>
            {task.due && <time dateTime={task.due}>{displayDate(task.due)}</time>}
          </li>)}</ul> : <p className={styles.emptyDesk}>{noteSection === "reminders" && notesView ? "No matching reminders." : "No matching tasks."}</p>}
        </div>
      </div>
    </div>}
    </section>}
  </div>;
}
