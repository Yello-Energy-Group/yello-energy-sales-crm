"use client";

import Image from "next/image";
import Link from "next/link";
import { CrmSidebarNav } from "@/components/crm-sidebar-nav";
import { useEffect, useMemo, useState } from "react";
import { previewLeads } from "@/app/lead-management/page";
import {
  getLeadActionFlag,
  LeadSiteType,
  LeadStatus,
  visibleLeadsForViewer,
} from "@/lib/leads/lead-management";
import { loadRepWorkspace, saveRepWorkspace } from "@/lib/leads/rep-workspace-storage";
import base from "../lead-management/lead-management.module.css";
import styles from "./rep-leads.module.css";

const signedInRep = "Jack";
const previewNow = new Date("2026-10-17T12:00:00+11:00");
const kanbanStages: LeadStatus[] = [
  "New Lead",
  "Attempt 1",
  "Attempt 2",
  "Attempt 3",
  "Attempt 4",
  "Attempted 5+",
  "Contacted",
  "Call Back 1",
  "Call Back 2",
  "Call Back 3",
  "Call Back 4+",
  "Nurture",
  "Approved",
  "Rejected",
];
const keyLeadStatuses = new Set<LeadStatus>(["New Lead", "Approved", "Contacted", "Nurture", "Rejected"]);
const extraPreviewStages: LeadStatus[] = ["Attempt 2", "Attempt 3", "Attempt 4", "Attempted 5+", "Contacted", "Call Back 1", "Nurture"];
const repPreviewLeads = [
  ...visibleLeadsForViewer(previewLeads, { role: "rep" as const, repName: signedInRep }).map((lead, index) => ({
    ...lead,
    leadStatus: (["New Lead", "Approved", "Attempt 1"] as LeadStatus[])[index] ?? "New Lead",
    documentsGiven: lead.lastActivity.toLowerCase().includes("uploaded") ? 1 : 0,
  })),
  ...previewLeads
    .filter((lead) => lead.clientName.startsWith("Demo Residential"))
    .slice(0, 7)
    .map((lead, index) => ({ ...lead, leadOwner: signedInRep, leadStatus: extraPreviewStages[index], documentsGiven: index % 4 })),
];

const dateFormatter = new Intl.DateTimeFormat("en-AU", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});

const dateTimeFormatter = new Intl.DateTimeFormat("en-AU", {
  day: "2-digit",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
});

type RepView = "All My Leads" | LeadSiteType | "Need Attention";
type OrganizerView = "list" | "kanban" | "calendar" | "meetings" | "book";
type MeetingRange = "next-day" | "next-7" | "next-14" | "end-month";
const meetingTimes = ["08:00", "08:30", "09:00", "09:30", "10:00", "10:30", "11:00", "11:30", "12:00", "12:30", "13:00", "13:30", "14:00", "14:30", "15:00", "15:30", "16:00", "16:30", "17:00", "17:30", "18:00", "18:30", "19:00"];

export default function RepLeadViewPage() {
  const [query, setQuery] = useState("");
  const [view, setView] = useState<RepView>("All My Leads");
  const [status, setStatus] = useState<LeadStatus | "All">("All");
  const [organizerView, setOrganizerView] = useState<OrganizerView>("list");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [appliedStatus, setAppliedStatus] = useState<LeadStatus | "All">("All");
  const [appliedDateFrom, setAppliedDateFrom] = useState("");
  const [appliedDateTo, setAppliedDateTo] = useState("");
  const [leadRecords, setLeadRecords] = useState(repPreviewLeads);
  const [meetingRange, setMeetingRange] = useState<MeetingRange>("next-day");
  const [bookingLeadId, setBookingLeadId] = useState(repPreviewLeads[0]?.id ?? "");
  const [bookingDate, setBookingDate] = useState("2026-10-20");
  const [bookingTime, setBookingTime] = useState("");
  const [workspaceLoaded, setWorkspaceLoaded] = useState(false);

  useEffect(() => {
    const requestedView = new URLSearchParams(window.location.search).get("view");
    if (["list", "kanban", "calendar", "meetings", "book"].includes(requestedView ?? "")) setOrganizerView(requestedView as OrganizerView);
    const stored = loadRepWorkspace();
    setLeadRecords((current) => current.map((lead) => stored[lead.id] ? { ...lead, ...stored[lead.id] } : lead));
    setWorkspaceLoaded(true);
  }, []);

  useEffect(() => {
    if (workspaceLoaded) saveRepWorkspace(leadRecords);
  }, [leadRecords, workspaceLoaded]);

  const myLeads = useMemo(
    () => leadRecords,
    [leadRecords],
  );

  const actionFlags = useMemo(
    () => new Map(myLeads.map((lead) => [lead.id, getLeadActionFlag(lead, previewNow)])),
    [myLeads],
  );

  const filteredLeads = useMemo(() => {
    const search = appliedQuery.trim().toLowerCase();
    return myLeads.filter((lead) => {
      if (view === "Residential" || view === "Commercial") {
        if (lead.siteType !== view) return false;
      }
      if (view === "Need Attention" && !actionFlags.get(lead.id)?.needsAction) return false;
      if (appliedStatus !== "All" && lead.leadStatus !== appliedStatus) return false;
      const created = new Date(lead.leadCreationDate);
      if (appliedDateFrom && created < new Date(`${appliedDateFrom}T00:00:00`)) return false;
      if (appliedDateTo && created > new Date(`${appliedDateTo}T23:59:59`)) return false;
      if (!search) return true;
      return [
        lead.id,
        lead.clientName,
        lead.companyName,
        lead.contact,
        lead.email,
        lead.leadNotes,
        lead.leadSource,
        lead.nextAction,
      ].some((value) => value?.toLowerCase().includes(search));
    });
  }, [actionFlags, appliedDateFrom, appliedDateTo, appliedQuery, appliedStatus, myLeads, view]);

  const applySearch = () => {
    setAppliedQuery(query);
    setAppliedStatus(status);
    setAppliedDateFrom(dateFrom);
    setAppliedDateTo(dateTo);
  };

  const clearFilters = () => {
    setQuery("");
    setView("All My Leads");
    setStatus("All");
    setDateFrom("");
    setDateTo("");
    setAppliedQuery("");
    setAppliedStatus("All");
    setAppliedDateFrom("");
    setAppliedDateTo("");
  };

  const moveLead = (leadId: string, nextStatus: LeadStatus) => {
    setLeadRecords((current) => current.map((lead) => lead.id === leadId
      ? { ...lead, leadStatus: nextStatus, statusChangedAt: new Date().toISOString(), lastActivity: `Moved to ${nextStatus}` }
      : lead));
  };

  const blockedMeetingSlots = useMemo(() => new Map(leadRecords.flatMap((lead) => {
    if (!lead.bookDateTime) return [];
    const booked = new Date(lead.bookDateTime);
    const bookedDate = `${booked.getFullYear()}-${String(booked.getMonth() + 1).padStart(2, "0")}-${String(booked.getDate()).padStart(2, "0")}`;
    if (bookedDate !== bookingDate) return [];
    const bookedTime = `${String(booked.getHours()).padStart(2, "0")}:${String(booked.getMinutes()).padStart(2, "0")}`;
    return [[bookedTime, lead.clientName] as const];
  })), [bookingDate, leadRecords]);

  const bookMeeting = () => {
    if (!bookingLeadId || !bookingDate || !bookingTime || blockedMeetingSlots.has(bookingTime)) return;
    const bookedAt = new Date(`${bookingDate}T${bookingTime}:00`).toISOString();
    setLeadRecords((current) => current.map((lead) => lead.id === bookingLeadId ? {
      ...lead,
      bookDateTime: bookedAt,
      lastActivity: "Meeting booked · Just now",
      nextAction: `Meeting · ${dateTimeFormatter.format(new Date(bookedAt))}`,
    } : lead));
    setBookingTime("");
  };

  const bookedLeads = useMemo(
    () => filteredLeads.filter((lead) => lead.bookDateTime).sort((a, b) => new Date(a.bookDateTime!).getTime() - new Date(b.bookDateTime!).getTime()),
    [filteredLeads],
  );

  const calendarDays = useMemo(() => {
    const monthStart = new Date(2026, 9, 1);
    const leadingDays = (monthStart.getDay() + 6) % 7;
    return Array.from({ length: 42 }, (_, index) => {
      const day = index - leadingDays + 1;
      if (day < 1 || day > 31) return null;
      return new Date(2026, 9, day);
    });
  }, []);

  const upcomingMeetings = useMemo(() => {
    const start = previewNow.getTime();
    const end = meetingRange === "next-day"
      ? start + 24 * 60 * 60 * 1000
      : meetingRange === "next-7"
        ? start + 7 * 24 * 60 * 60 * 1000
        : meetingRange === "next-14"
          ? start + 14 * 24 * 60 * 60 * 1000
          : new Date("2026-10-31T23:59:59+11:00").getTime();
    return bookedLeads.filter((lead) => {
      const bookedAt = new Date(lead.bookDateTime!).getTime();
      return bookedAt >= start && bookedAt <= end;
    });
  }, [bookedLeads, meetingRange]);

  return (
    <main className={base.appShell}>
      <aside className={base.sidebar}>
        <div className={base.logoWrap}>
          <Image src="/yello-energy-group-logo.jpg" alt="Yello Energy Group" width={529} height={139} priority />
        </div>
        <CrmSidebarNav active="rep-leads" activeClass={base.active} view="rep" />
        <section className={base.supportCard}>
          <span>Your Focus</span>
          <strong>Make the connection count.</strong>
          <p>Open the client, use the notes, and keep the next contact clear.</p>
        </section>
        <div className={base.userCard}>
          <b>JR</b><div><strong>Jack</strong><span>Sales Representative</span></div>
        </div>
      </aside>

      <section className={base.workspace}>
        <div className={base.content}>
          <div className={base.breadcrumb}>Leads <b>›</b> My Leads</div>

          <section className={`${base.hero} ${styles.repHero}`}>
            <div>
              <span className={base.kicker}>Your Allocated Leads</span>
              <h1>Start the Conversation.</h1>
              <p>Find the client, understand the notes and make the next contact. Only leads allocated to you appear here.</p>
            </div>
          </section>

          <section className={`${base.registerCard} ${styles.workCard}`}>
            <div className={base.registerHeading}>
              <div><span>My Lead View</span><h2>Clients Ready for Your Attention</h2></div>
              <div className={styles.headingActions}>
                <div className={styles.organizerTabs} role="tablist" aria-label="Lead organizer view">
                  <button type="button" role="tab" aria-selected={organizerView === "list"} className={organizerView === "list" ? styles.activeOrganizerTab : ""} onClick={() => setOrganizerView("list")}>List View</button>
                  <button type="button" role="tab" aria-selected={organizerView === "kanban"} className={organizerView === "kanban" ? styles.activeOrganizerTab : ""} onClick={() => setOrganizerView("kanban")}>Kanban View</button>
                  <button type="button" role="tab" aria-selected={organizerView === "calendar"} className={organizerView === "calendar" ? styles.activeOrganizerTab : ""} onClick={() => setOrganizerView("calendar")}>▦ Calendar</button>
                  <button type="button" role="tab" aria-selected={organizerView === "meetings"} className={organizerView === "meetings" ? styles.activeOrganizerTab : ""} onClick={() => setOrganizerView("meetings")}>Upcoming Meetings</button>
                  <button type="button" role="tab" aria-selected={organizerView === "book"} className={organizerView === "book" ? styles.activeOrganizerTab : ""} onClick={() => setOrganizerView("book")}>Book a Meeting</button>
                </div>
                <Link href="/lead-creation?mode=rep" className={`${base.createButton} ${styles.createOwnLead}`}><span>＋</span>Create Own Lead</Link>
              </div>
            </div>

            <div className={base.viewTabs} role="tablist" aria-label="My lead view">
              {(["All My Leads", "Residential", "Commercial", "Need Attention"] as const).map((option) => (
                <button key={option} type="button" role="tab" aria-selected={view === option} className={view === option ? base.activeTab : ""} onClick={() => setView(option)}>
                  {option}
                </button>
              ))}
            </div>

            <div className={styles.toolbar}>
              <label className={`${base.searchField} ${styles.searchField}`}>
                <span>Search My Leads</span>
                <div><b>⌕</b><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Client, Lead ID, phone, email, notes or source" /></div>
              </label>
              <label className={styles.statusField}>
                <span>Lead Status</span>
                <select value={status} onChange={(event) => setStatus(event.target.value as LeadStatus | "All")}>
                  <option>All</option>
                  <option value="New Lead">NEW LEAD</option>
                  <option>Attempt 1</option><option>Attempt 2</option><option>Attempt 3</option><option>Attempt 4</option><option>Attempted 5+</option>
                  <option value="Contacted">CONTACTED</option><option>Call Back 1</option><option>Call Back 2</option><option>Call Back 3</option><option>Call Back 4+</option>
                  <option value="Approved">APPROVED</option>
                  <option value="Nurture">NURTURE</option>
                  <option value="Rejected">REJECTED</option>
                </select>
              </label>
              <label className={styles.dateField}><span>Created From</span><input type="date" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} /></label>
              <label className={styles.dateField}><span>Created To</span><input type="date" value={dateTo} onChange={(event) => setDateTo(event.target.value)} /></label>
              <button type="button" className={styles.searchButton} onClick={applySearch}>⌕ Search Leads</button>
              <button type="button" className={base.clearButton} onClick={clearFilters}>× Clear</button>
            </div>

            <div className={base.resultBar}>
              <span><b>{filteredLeads.length}</b> allocated {filteredLeads.length === 1 ? "lead" : "leads"} shown</span>
            </div>

            {organizerView === "book" ? <div className={styles.bookingView}>
              <header><div><span>BOOK A MEETING</span><h3>Choose an Available Time.</h3><p>Booked times are blocked immediately so you can confirm a genuine opening while speaking with the client.</p></div><b>Jack&apos;s Calendar</b></header>
              <div className={styles.bookingControls}>
                <label><span>Client</span><select value={bookingLeadId} onChange={(event) => setBookingLeadId(event.target.value)}>{myLeads.map((lead) => <option key={lead.id} value={lead.id}>{lead.clientName} · {lead.id}</option>)}</select></label>
                <label><span>Meeting Date</span><input type="date" value={bookingDate} min="2026-10-19" onChange={(event) => { setBookingDate(event.target.value); setBookingTime(""); }} /></label>
              </div>
              <section className={styles.timeSlots} aria-label="Available meeting times">
                {meetingTimes.map((time) => { const bookedBy = blockedMeetingSlots.get(time); return <button key={time} type="button" disabled={Boolean(bookedBy)} className={bookingTime === time ? styles.selectedTime : ""} onClick={() => setBookingTime(time)}><strong>{new Intl.DateTimeFormat("en-AU", { hour: "numeric", minute: "2-digit" }).format(new Date(`${bookingDate}T${time}:00`))}</strong><span>{bookedBy ? `Booked · ${bookedBy}` : "Available"}</span></button>; })}
              </section>
              <footer><span>{bookingTime ? `${myLeads.find((lead) => lead.id === bookingLeadId)?.clientName} · ${dateFormatter.format(new Date(`${bookingDate}T00:00:00`))} at ${bookingTime}` : "Select an available time to continue."}</span><button type="button" disabled={!bookingTime} onClick={bookMeeting}>Confirm Meeting</button></footer>
            </div> : organizerView === "meetings" ? <div className={styles.meetingsView}>
              <div className={styles.meetingsHeading}><div><span>Upcoming Meetings</span><h3>Know Who You Are Speaking With Next.</h3></div></div>
              <div className={styles.meetingTabs} role="tablist" aria-label="Meeting timeframe">
                {([ ["next-day", "Next Day"], ["next-7", "Next 7 Days"], ["next-14", "Next 14 Days"], ["end-month", "End of Month"] ] as [MeetingRange, string][]).map(([range, label]) => <button key={range} type="button" role="tab" aria-selected={meetingRange === range} className={meetingRange === range ? styles.activeMeetingTab : ""} onClick={() => setMeetingRange(range)}>{label}</button>)}
              </div>
              <div className={styles.meetingList}>
                {upcomingMeetings.map((lead) => <article key={lead.id}>
                  <time>{dateTimeFormatter.format(new Date(lead.bookDateTime!))}</time>
                  <div><Link href={`/client-profile?leadId=${lead.id}`}>{lead.clientName}</Link><span>{lead.contact} · {lead.leadSource}</span></div>
                  <p>{lead.leadNotes}</p>
                  <strong>{lead.nextAction}</strong>
                  <Link className={styles.openActivityButton} href={`/client-profile?leadId=${lead.id}&activity=open`}>Open Activity Log →</Link>
                </article>)}
                {!upcomingMeetings.length && <div className={base.emptyState}><strong>No meetings in this period.</strong><span>Choose a wider meeting timeframe or check the Calendar.</span></div>}
              </div>
            </div> : organizerView === "calendar" ? <div className={styles.calendarView}>
              <div className={styles.calendarReturnRow}><Link href="/client-profile" className={styles.returnToClient}>← Back to Client Register</Link><span>Return to the client search and profile register.</span></div>
              <div className={styles.calendarHeading}><div><span>Grid Calendar</span><h3>October 2026</h3></div><p><b>Google Calendar sync point</b> · Booked leads appear as Yello blocks here and will sync when the approved connection is enabled.</p></div>
              <div className={styles.calendarWeekdays}>{["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => <span key={day}>{day}</span>)}</div>
              <div className={styles.calendarGrid}>
                {calendarDays.map((day, index) => {
                  if (!day) return <div key={`blank-${index}`} className={styles.calendarBlank} />;
                  const dayLeads = bookedLeads.filter((lead) => {
                    const booked = new Date(lead.bookDateTime!);
                    return booked.getFullYear() === day.getFullYear() && booked.getMonth() === day.getMonth() && booked.getDate() === day.getDate();
                  });
                  return <section key={day.toISOString()} className={dayLeads.length ? styles.calendarDayBooked : ""}>
                    <time>{day.getDate()}</time>
                    {dayLeads.map((lead) => <article key={lead.id}>
                      <span>{new Intl.DateTimeFormat("en-AU", { hour: "numeric", minute: "2-digit" }).format(new Date(lead.bookDateTime!))}</span>
                      <Link href={`/client-profile?leadId=${lead.id}`}>{lead.clientName}</Link>
                      <Link href={`/client-profile?leadId=${lead.id}&activity=open`}>Activity</Link>
                    </article>)}
                  </section>;
                })}
              </div>
            </div> : organizerView === "kanban" ? <div className={styles.kanbanWrap} aria-label="Lead approval Kanban">
              {kanbanStages.map((stage) => {
                const stageLeads = filteredLeads.filter((lead) => lead.leadStatus === stage);
                return <section key={stage} className={`${styles.kanbanColumn} ${stage === "Approved" ? styles.approvedColumn : stage === "Rejected" ? styles.rejectedColumn : ""} ${keyLeadStatuses.has(stage) ? styles.keyStageColumn : ""}`} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { const leadId = event.dataTransfer.getData("text/lead-id"); if (leadId) moveLead(leadId, stage); }}>
                  <header><span>{stage}</span><b>{stageLeads.length}</b></header>
                  <div>
                    {stageLeads.map((lead) => <article key={lead.id} draggable onDragStart={(event) => event.dataTransfer.setData("text/lead-id", lead.id)} className={lead.bookDateTime ? styles.bookedCard : ""}>
                      {lead.bookDateTime && <span className={styles.bookedBadge}>▦ Booked</span>}
                      <Link href={`/client-profile?leadId=${lead.id}`}>{lead.clientName}</Link>
                      <small>{lead.id} · {lead.siteType}</small>
                      <a href={`tel:${lead.contact}`}>{lead.contact}</a>
                      <p>{lead.leadNotes}</p>
                      <dl><div><dt>Source</dt><dd>{lead.leadSource}</dd></div><div><dt>Bill Amount</dt><dd>{lead.billAmount !== undefined ? `$${lead.billAmount.toLocaleString("en-AU")}` : "Not Given"}</dd></div><div><dt>Documents Given</dt><dd>{lead.documentsGiven ?? 0}</dd></div></dl>
                      <strong>{lead.nextAction}</strong>
                      <Link className={styles.openActivityButton} href={`/client-profile?leadId=${lead.id}&activity=open`}>Open Activity Log →</Link>
                      <label><span>Move Stage</span><select value={lead.leadStatus} onChange={(event) => moveLead(lead.id, event.target.value as LeadStatus)}>{kanbanStages.map((option) => <option key={option} value={option}>{keyLeadStatuses.has(option) ? option.toUpperCase() : option}</option>)}</select></label>
                    </article>)}
                    {!stageLeads.length && <p className={styles.emptyColumn}>No leads</p>}
                  </div>
                </section>;
              })}
            </div> : <div className={`${base.tableWrap} ${styles.repTable}`}>
              <table>
                <thead>
                  <tr>
                    <th>Lead ID</th>
                    <th>Client Name</th>
                    <th>Client Details</th>
                    <th>Lead Status</th>
                    <th>Lead Notes</th>
                    <th>Lead Source</th>
                    <th>Bill Amount</th>
                    <th>Documents Given</th>
                    <th>Contact Time</th>
                    <th>Last Activity</th>
                    <th>Next Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredLeads.map((lead) => {
                    const action = actionFlags.get(lead.id);
                    return (
                      <tr key={lead.id} className={lead.bookDateTime ? styles.bookedRow : ""}>
                        <td><strong className={base.leadId}>{lead.id}</strong></td>
                        <td><Link className={base.clientLink} href={`/client-profile?leadId=${lead.id}`}>{lead.clientName}{lead.companyName && <small>{lead.companyName}</small>}<span>Open client →</span></Link><Link className={styles.inlineActivityLink} href={`/client-profile?leadId=${lead.id}&activity=open`}>Activity Log →</Link></td>
                        <td><div className={styles.contactStack}><a href={`tel:${lead.contact}`}>{lead.contact}</a>{lead.email && <a href={`mailto:${lead.email}`}>{lead.email}</a>}</div></td>
                        <td><span className={`${base.status} ${base[lead.leadStatus.toLowerCase().replace(/[^a-z0-9]/g, "")]} ${keyLeadStatuses.has(lead.leadStatus) ? styles.keyStatus : ""}`}>{keyLeadStatuses.has(lead.leadStatus) ? lead.leadStatus.toUpperCase() : lead.leadStatus}</span>{action?.needsAction && <span className={base.actionFlag} title={action.reason}>Need Attention</span>}</td>
                        <td><p className={base.notes}>{lead.leadNotes}</p></td>
                        <td>{lead.leadSource}</td>
                        <td>{lead.billAmount !== undefined ? `$${lead.billAmount.toLocaleString("en-AU")}` : "Not Given"}</td>
                        <td><strong className={styles.documentCount}>{lead.documentsGiven ?? 0}</strong></td>
                        <td>{lead.bookDateTime ? dateTimeFormatter.format(new Date(lead.bookDateTime)) : lead.contactDueAt ? <span className={base.contactDue}>Contact by {dateTimeFormatter.format(new Date(lead.contactDueAt))}</span> : <span className={base.actionFlag}>Contact time required</span>}</td>
                        <td>{lead.lastActivity}<small className={styles.createdDate}>Created {dateFormatter.format(new Date(lead.leadCreationDate))}</small></td>
                        <td><strong className={styles.nextAction}>{lead.nextAction}</strong></td>
                      </tr>
                    );
                  })}
                  {!filteredLeads.length && <tr><td colSpan={11}><div className={base.emptyState}><strong>No allocated leads match this search.</strong><span>Clear the filters and try again.</span></div></td></tr>}
                </tbody>
              </table>
            </div>}
          </section>

          <section className={base.scopeNote}>
            <div><span>Simple by Design</span><strong>Everything here helps you contact the client.</strong></div>
            <p>This page stays focused on your allocated clients, contact details, lead notes, source, timing and the next action.</p>
          </section>
        </div>
      </section>
    </main>
  );
}
