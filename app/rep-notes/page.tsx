"use client";

import { crmDateFormatter } from "@/lib/crm-date.mjs";
import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import { CrmSidebarNav } from "@/components/crm-sidebar-nav";
import Link from "@/components/review-link";
import { previewRepName } from "@/lib/reactivation";
import { addRepNote, loadRepNotes, parseNoteSection, repPersonalWorkChanged, setRepNoteDone, type NoteSection, type RepNote } from "@/lib/rep-personal-work";
import base from "../lead-management/lead-management.module.css";
import styles from "./rep-notes.module.css";

const dateTime = crmDateFormatter({ day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Australia/Sydney" });

export default function RepNotesPage() {
  const [notes, setNotes] = useState<RepNote[]>([]);
  const [rep, setRep] = useState<string>();
  const [returnView, setReturnView] = useState("notes");
  const [returnSection, setReturnSection] = useState<NoteSection>();
  const [kind, setKind] = useState<RepNote["kind"]>("Note");
  const [important, setImportant] = useState(false);
  const [title, setTitle] = useState("");
  const [detail, setDetail] = useState("");
  const [dueAt, setDueAt] = useState("");
  const [message, setMessage] = useState("");
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setRep(previewRepName(params.get("rep")));
    const section = parseNoteSection(params.get("noteSection"));
    setReturnSection(section);
    setImportant(section === "important");
    const entryKind = params.get("kind");
    if (entryKind === "Task" || entryKind === "Reminder") setKind(entryKind);
    if (entryKind === "Task" && !section) setReturnView("tasks");
  }, []);
  useEffect(() => {
    if (!rep) return;
    const refresh = () => setNotes(loadRepNotes(rep));
    refresh();
    for (const event of ["storage", repPersonalWorkChanged]) window.addEventListener(event, refresh);
    return () => {
      for (const event of ["storage", repPersonalWorkChanged]) window.removeEventListener(event, refresh);
    };
  }, [rep]);
  useEffect(() => {
    const entry = notes.find(note => "#entry-" + encodeURIComponent(note.id) === window.location.hash);
    if (entry) document.getElementById("entry-" + entry.id)?.scrollIntoView({ block: "center" });
  }, [notes]);
  const openTasks = useMemo(() => notes.filter((note) => note.kind !== "Note" && !note.done).length, [notes]);
  const dueReminders = notes.filter((note) => note.kind !== "Note" && !note.done && note.dueAt && new Date(note.dueAt).getTime() <= Date.now()).length;
  function saveNote() {
    if (!rep) return;
    if (!title.trim() || !detail.trim()) { setMessage("Add a title and note before saving."); return; }
    if (kind !== "Note" && !Number.isFinite(Date.parse(dueAt))) { setMessage("Choose a reminder date and time."); return; }
    try {
      addRepNote(rep, {
        id: crypto.randomUUID(), title: title.trim(), detail: detail.trim(), kind,
        dueAt: kind === "Note" ? "" : new Date(dueAt).toISOString(),
        done: false, createdAt: new Date().toISOString(),
        important: kind === "Note" && important,
      });
    } catch { setMessage("Could not save the entry."); return; }
    if (returnView === "notes") setReturnSection(kind === "Task" ? "planner" : kind === "Reminder" ? "reminders" : important ? "important" : "random");
    setTitle(""); setDetail(""); setDueAt(""); setMessage(`${kind} saved.`);
  }
  function toggleEntry(note: RepNote) {
    if (!rep) return;
    try { setRepNoteDone(rep, note.id, !note.done); }
    catch { setMessage("Could not update the entry."); }
  }
  return <main className={base.appShell}>
    <aside className={base.sidebar}><div className={base.logoWrap}><Image src="/yello-energy-group-logo.jpg" alt="Yello Energy Group" width={529} height={139} priority /></div><CrmSidebarNav active="rep-notes" activeClass={base.active} view="rep" previewRep={rep} /><div className={base.userCard}><b>{rep?.slice(0, 1)}</b><div><strong>{rep}</strong><span>Sales Representative</span></div></div></aside>
    <section className={base.workspace}><div className={base.content}>
      <div className={base.breadcrumb}><Link href={"/rep-dashboard?" + new URLSearchParams({ workspace: returnView, rep: rep ?? "Jack", ...(returnSection ? { noteSection: returnSection } : {}) })}>{returnView === "tasks" ? "My Tasks" : "Dashboard Notes"}</Link> <b>›</b> Rep Notes</div>
      <section data-crm-hero className={`crm-workspace-hero ${base.hero} ${styles.hero}`}><div><span className={base.kicker}>PERSONAL WORKSPACE</span><h1>Rep Notes.</h1><p>Keep your own notes, reminders and tasks in one place.</p></div><strong className={styles.openCount}>{openTasks} OPEN</strong></section>
      {dueReminders > 0 && <div className={styles.dueAlert} role="status">{dueReminders} {dueReminders === 1 ? "reminder needs" : "reminders need"} your attention today.</div>}
      <div className={styles.layout}>
        <section className={styles.editor}>
          <header><span>ADD TO YOUR WORKSPACE</span><h2>Write it down.</h2></header>
          <div className={styles.kindTabs} role="group" aria-label="Entry type">
            {(["Note", "Reminder", "Task"] as const).map((option) => <button key={option} type="button" aria-pressed={kind === option} className={kind === option ? styles.selected : ""} onClick={() => setKind(option)}>{option}</button>)}
          </div>
          <label>Title<input value={title} onChange={event => setTitle(event.target.value)} placeholder="What is this about?" /></label>
          <label>Notes<textarea value={detail} onChange={event => setDetail(event.target.value)} placeholder="Add the detail you want to remember." /></label>
          {kind === "Note"
            ? <label className={styles.importantOption}><input type="checkbox" checked={important} onChange={event => setImportant(event.target.checked)} />Mark as important</label>
            : <label>Remind me on<input type="datetime-local" value={dueAt} onChange={event => setDueAt(event.target.value)} /></label>}
          <div className={styles.saveRow}><p role="status">{message}</p><button type="button" onClick={saveNote}>Save {kind}</button></div>
        </section>
        <section className={styles.entries}><header><span>YOUR ENTRIES</span><h2>Latest first</h2></header>{notes.length ? notes.map((note) => <article id={"entry-" + note.id} key={note.id} className={note.done ? styles.done : ""}><div><span>{note.kind}</span><time>{dateTime.format(new Date(note.createdAt))}</time></div><h3>{note.title}</h3><p>{note.detail}</p>{note.dueAt && <strong className={new Date(note.dueAt).getTime() < Date.now() && !note.done ? styles.overdue : ""}>{new Date(note.dueAt).getTime() < Date.now() && !note.done ? "Overdue · " : "Due · "}{dateTime.format(new Date(note.dueAt))}</strong>}{note.kind !== "Note" && <button type="button" onClick={() => toggleEntry(note)}>{note.done ? "Mark open" : "Mark complete"}</button>}</article>) : <p className={styles.empty}>No notes yet. Add your first entry on the left.</p>}</section>
      </div>
    </div></section>
  </main>;
}
