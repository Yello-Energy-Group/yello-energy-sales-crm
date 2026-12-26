"use client";

import { CLIENT_TYPE_LABEL } from "@/lib/leads/lead-management";

import Image from "next/image";
import { useReviewAdmission } from "@/lib/hosting/browser-admission";
import Link from "@/components/review-link";
import { hostedReview } from "@/lib/hosting/profile";
import { CrmSidebarNav } from "@/components/crm-sidebar-nav";
import { useEffect, useMemo, useRef, useState } from "react";
import { applyLeadReactivation, loadReactivationEvents, previewRepName } from "@/lib/reactivation";
import { previewLeads } from "@/app/lead-management/page";
import {
  getLeadActionFlag,
  getLeadLatestUpdate,
  hasMissedContactDeadline,
  LeadSiteType,
  LeadStatus,
  LeadSummary,
  visibleLeadsForViewer,
} from "@/lib/leads/lead-management";
import { appendLeadWorkEntry, LeadWorkEntry, loadCreatedRepLeads, loadLeadWorkEntries, loadMissedContactReviews, loadRepWorkspace, MissedContactReview, saveMissedContactReviews, saveQualifiedLead, saveRepWorkspace, uniqueLeadWorkEntries } from "@/lib/leads/rep-workspace-storage";
import base from "../lead-management/lead-management.module.css";
import styles from "./rep-leads.module.css";

const defaultPreviewRep = "Jack";
const kanbanStages: LeadStatus[] = ["New Lead", "Working On It", "Qualified", "Nurture", "Rejected"];
const keyLeadStatuses = new Set<LeadStatus>(kanbanStages);
const extraPreviewStages: LeadStatus[] = ["Attempt 2", "Attempt 3", "Attempt 4", "Attempted 5+", "Contacted", "Call Back 1", "Nurture"];
const repPreviewLeads = [
  ...visibleLeadsForViewer(previewLeads, { role: "rep" as const, repName: defaultPreviewRep }).map((lead, index) => ({
    ...lead,
    leadStatus: (["New Lead", "Working On It", "Working On It"] as LeadStatus[])[index] ?? "New Lead",
    documentsGiven: lead.lastActivity.toLowerCase().includes("uploaded") ? 1 : 0,
  })),
  ...previewLeads
    .filter((lead) => lead.clientName.startsWith("Demo Residential"))
    .slice(0, 7)
    .map((lead, index) => ({ ...lead, leadOwner: defaultPreviewRep, leadStatus: extraPreviewStages[index], documentsGiven: index % 4 })),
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
type LeadFilterStatus = "All" | "New Lead" | "Working On It" | "Qualified" | "Nurture" | "Rejected";
type KanbanClosedView = "current" | "Qualified" | "Nurture" | "Rejected" | "all";
const fullDate = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "long", year: "numeric", timeZone: "Australia/Sydney" });
const fullDateTime = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Australia/Sydney" });
const dateTimeInput = new Intl.DateTimeFormat("sv-SE", { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Australia/Sydney" });
function toDateTimeInput(value: string) { return dateTimeInput.format(new Date(value)).replace(" ", "T"); }
function repStatus(status: LeadStatus): Exclude<LeadFilterStatus, "All"> {
  if (status === "Qualified") return "Qualified";
  if (status === "Nurture" || status === "Rejected" || status === "New Lead") return status;
  return "Working On It";
}
function leadLocation(lead: LeadSummary) { return lead.location?.trim() || "Location not recorded"; }
function isCurrentStageMonth(lead: LeadSummary) {
  const stageDate = new Date(lead.statusChangedAt || lead.lastUpdatedAt || lead.leadCreationDate);
  const formatter = new Intl.DateTimeFormat("en-AU", { month: "2-digit", year: "numeric", timeZone: "Australia/Sydney" });
  return formatter.format(stageDate) === formatter.format(new Date());
}
function contactHref(phone: string, channel: "sms" | "whatsapp") {
  const digits = phone.replace(/\D/g, "");
  return channel === "sms" ? `sms:${digits}` : `https://wa.me/${digits.startsWith("0") ? `61${digits.slice(1)}` : digits}`;
}
const meetingTimes = ["08:00", "08:30", "09:00", "09:30", "10:00", "10:30", "11:00", "11:30", "12:00", "12:30", "13:00", "13:30", "14:00", "14:30", "15:00", "15:30", "16:00", "16:30", "17:00", "17:30", "18:00", "18:30", "19:00"];

export default function RepLeadViewPage() {
  const { open: admitSelection, cancel: cancelSelection } = useReviewAdmission();
  const [signedInRep, setSignedInRep] = useState(defaultPreviewRep);
  const [query, setQuery] = useState("");
  const [view, setView] = useState<RepView>("All My Leads");
  const [organizerView, setOrganizerView] = useState<OrganizerView>("list");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [appliedStatus, setAppliedStatus] = useState<LeadFilterStatus>("All");
  const [month, setMonth] = useState("All");
  const [year, setYear] = useState("All");
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [workEntries, setWorkEntries] = useState<LeadWorkEntry[]>([]);
  const [noteDraft, setNoteDraft] = useState("");
  const [nextActionDraft, setNextActionDraft] = useState("");
  const [followUpDraft, setFollowUpDraft] = useState("");
  const [workMessage, setWorkMessage] = useState("");
  const [callDraft, setCallDraft] = useState(1);
  const [callOutcome, setCallOutcome] = useState("No answer");
  const [missReasonDraft, setMissReasonDraft] = useState("");
  const [missedReviews, setMissedReviews] = useState<MissedContactReview[]>([]);
  const [kanbanClosedView, setKanbanClosedView] = useState<KanbanClosedView>("current");
  const [clockTick, setClockTick] = useState(0);
  const registerTopScroll = useRef<HTMLDivElement>(null);
  const registerBodyScroll = useRef<HTMLDivElement>(null);
  const kanbanTopScroll = useRef<HTMLDivElement>(null);
  const kanbanBodyScroll = useRef<HTMLDivElement>(null);
  const [appliedDateFrom, setAppliedDateFrom] = useState("");
  const [appliedDateTo, setAppliedDateTo] = useState("");
  const [leadRecords, setLeadRecords] = useState<LeadSummary[]>(repPreviewLeads);
  const [meetingRange, setMeetingRange] = useState<MeetingRange>("next-day");
  const [bookingLeadId, setBookingLeadId] = useState(repPreviewLeads[0]?.id ?? "");
  const [bookingClientPending, setBookingClientPending] = useState(false);
  const [bookingDate, setBookingDate] = useState(() => new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()));
  const [bookingTime, setBookingTime] = useState("");
  const pendingBooking = useRef<{ leadId: string; date: string } | null>(null);
  const [workspaceLoaded, setWorkspaceLoaded] = useState(false);

  useEffect(() => {
    const requestedView = new URLSearchParams(window.location.search).get("view");
    if (["list", "kanban", "calendar", "meetings", "book"].includes(requestedView ?? "")) setOrganizerView(requestedView as OrganizerView);
    const requestedLeadId = new URLSearchParams(window.location.search).get("leadId");
    if (requestedLeadId && requestedView === "book") setBookingLeadId(requestedLeadId);
    else if (requestedLeadId) setSelectedLeadId(requestedLeadId);
    const rep = previewRepName(new URLSearchParams(window.location.search).get("rep"));
    const stored = loadRepWorkspace();
    const events = loadReactivationEvents();
    const unique = new Map([...previewLeads, ...repPreviewLeads, ...loadCreatedRepLeads()].map((lead) => [lead.id, lead]));
    const records = [...unique.values()].map((lead) => {
      const saved = stored[lead.id];
      return applyLeadReactivation(saved ? { ...lead, ...saved, leadStatus: repStatus(saved.leadStatus) } : lead, events);
    });
    setSignedInRep(rep);
    setLeadRecords(visibleLeadsForViewer(records, { role: "rep", repName: rep }));
    const assignmentEntries: LeadWorkEntry[] = events.filter((event) => event.record.kind === "Lead").map((event) => ({
      id: `reactivation:${event.resultId}:${event.at}`, leadId: event.resultId, createdAt: event.at, kind: "Status",
      detail: `${event.action === "Reopen" ? "Reopened" : "Reassigned"} · ${event.record.stage} · ${event.record.owner} → ${event.assignedTo} · ${event.note}`,
    }));
    setWorkEntries([...assignmentEntries, ...loadLeadWorkEntries()]);
    setMissedReviews(loadMissedContactReviews());
    setWorkspaceLoaded(true);
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => setClockTick((current) => current + 1), 60_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!workspaceLoaded) return;
    const now = new Date();
    const existing = loadMissedContactReviews();
    const added = leadRecords.filter((lead) => hasMissedContactDeadline(lead, now) && !existing.some((item) => item.leadId === lead.id && item.dueAt === lead.contactDueAt)).map((lead): MissedContactReview => ({ id: crypto.randomUUID(), leadId: lead.id, clientName: lead.clientName, leadOwner: lead.leadOwner, dueAt: lead.contactDueAt!, detectedAt: now.toISOString(), reason: "", status: "Reason needed" }));
    if (!added.length) { setMissedReviews(existing); return; }
    saveMissedContactReviews([...added, ...existing]);
    setMissedReviews([...added, ...existing]);
    for (const item of added) {
      const entry: LeadWorkEntry = { id: crypto.randomUUID(), leadId: item.leadId, createdAt: item.detectedAt, kind: "Missed Deadline", detail: `Contact due ${fullDateTime.format(new Date(item.dueAt))} was missed. Reason and management review required.`, eventKey: `missed-contact:${item.leadId}:${item.dueAt}` };
      if (appendLeadWorkEntry(entry)) setWorkEntries((current) => [entry, ...current]);
    }
  }, [leadRecords, workspaceLoaded, clockTick]);

  useEffect(() => {
    if (workspaceLoaded) saveRepWorkspace(leadRecords);
  }, [leadRecords, workspaceLoaded]);

  useEffect(() => {
    if (!workspaceLoaded || !selectedLeadId) return;
    const lead = leadRecords.find((item) => item.id === selectedLeadId);
    if (!lead) return;
    setCallDraft(Math.min((lead.callAttempt ?? 0) + 1, 10));
    setNextActionDraft(lead.nextAction || "");
    setFollowUpDraft(lead.contactDueAt ? toDateTimeInput(lead.contactDueAt) : "");
  }, [selectedLeadId, workspaceLoaded]);

  const myLeads = useMemo(
    () => leadRecords,
    [leadRecords],
  );
  const selectedLead = myLeads.find((lead) => lead.id === selectedLeadId) ?? null;
  const selectedEntries = uniqueLeadWorkEntries(workEntries.filter((entry) => entry.leadId === selectedLeadId).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)));
  const selectedMissedReview = missedReviews.find((item) => item.leadId === selectedLeadId && item.status !== "Reviewed") ?? null;
  const missedNotifications = missedReviews.filter((item) => item.leadOwner === signedInRep && item.status === "Reason needed");
  const availableYears = Array.from(new Set(myLeads.map((lead) => String(new Date(lead.leadCreationDate).getFullYear())))).sort((a, b) => b.localeCompare(a));
  const statusCounts = Object.fromEntries(kanbanStages.map((stage) => [stage, myLeads.filter((lead) => repStatus(lead.leadStatus) === stage).length]));

  const actionFlags = useMemo(
    () => new Map(myLeads.map((lead) => [lead.id, hasMissedContactDeadline(lead, new Date()) ? { needsAction: true, reason: "Contact overdue" as const } : getLeadActionFlag(lead, new Date())])),
    [myLeads, clockTick],
  );

  const filteredLeads = useMemo(() => {
    const search = appliedQuery.trim().toLowerCase();
    return myLeads.filter((lead) => {
      if (view === "Residential" || view === "Commercial") {
        if (lead.siteType !== view) return false;
      }
      if (view === "Need Attention" && !actionFlags.get(lead.id)?.needsAction) return false;
      if (appliedStatus !== "All" && repStatus(lead.leadStatus) !== appliedStatus) return false;
      const created = new Date(lead.leadCreationDate);
      if (month !== "All" && String(created.getMonth() + 1) !== month) return false;
      if (year !== "All" && String(created.getFullYear()) !== year) return false;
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
        lead.location,
        fullDate.format(created),
        String(created.getDate()),
        String(created.getMonth() + 1),
        String(created.getFullYear()),
      ].some((value) => value?.toLowerCase().includes(search));
    });
  }, [actionFlags, appliedDateFrom, appliedDateTo, appliedQuery, appliedStatus, month, year, myLeads, view]);

  const applyLeadFilters = (change: () => void) => {
    if (organizerView === "list") {
      cancelSelection();
      change();
    } else if (organizerView === "book") {
      change();
    } else {
      void admitSelection(change);
    }
  };

  const applySearch = () => {
    applyLeadFilters(() => {
      setAppliedQuery(query);
      setAppliedDateFrom(dateFrom);
      setAppliedDateTo(dateTo);
    });
  };

  const clearFilters = () => {
    setQuery("");
    setDateFrom("");
    setDateTo("");
    applyLeadFilters(() => {
      setView("All My Leads");
      setAppliedQuery("");
      setAppliedStatus("All");
      setMonth("All");
      setYear("All");
      setAppliedDateFrom("");
      setAppliedDateTo("");
    });
  };

  const moveLead = (leadId: string, nextStatus: LeadStatus) => {
    const lead = leadRecords.find((row) => row.id === leadId);
    if (!lead || repStatus(lead.leadStatus) === nextStatus) return;
    const now = new Date().toISOString();
    const updated = { ...lead, leadStatus: nextStatus, statusChangedAt: now, lastUpdatedAt: now, lastActivity: `Status changed to ${nextStatus}` };
    setLeadRecords((current) => current.map((row) => row.id === leadId ? updated : row));
    const entry: LeadWorkEntry = { id: crypto.randomUUID(), leadId, createdAt: now, kind: "Status", detail: `${repStatus(lead.leadStatus)} → ${nextStatus}` };
    appendLeadWorkEntry(entry);
    setWorkEntries((current) => [entry, ...current]);
    saveQualifiedLead(updated);
  };

  const leadWorkspaceHref = (search = "") => {
    const params = new URLSearchParams(search);
    params.set("rep", signedInRep);
    return `/rep-leads?${params}`;
  };
  const navigateHosted = (search = "") => {
    window.location.assign(leadWorkspaceHref(search));
  };
  const openLead = (lead: LeadSummary) => {
    if (hostedReview) return navigateHosted(`leadId=${encodeURIComponent(lead.id)}`);
    setSelectedLeadId(lead.id);
    setNoteDraft("");
    setNextActionDraft(lead.nextAction || "");
    setFollowUpDraft(lead.contactDueAt ? toDateTimeInput(lead.contactDueAt) : "");
    setWorkMessage("");
    setCallDraft(Math.min((lead.callAttempt ?? 0) + 1, 10));
    setCallOutcome("No answer");
    setMissReasonDraft("");
    window.history.replaceState(null, "", leadWorkspaceHref(new URLSearchParams({ leadId: lead.id }).toString()));
  };
  const closeLead = () => {
    if (hostedReview) return navigateHosted();
    setSelectedLeadId(null);
    setWorkMessage("");
    window.history.replaceState(null, "", leadWorkspaceHref());
  };
  const openBooking = (lead: LeadSummary) => {
    const search = `view=book&leadId=${encodeURIComponent(lead.id)}`;
    if (hostedReview) return navigateHosted(search);
    setBookingLeadId(lead.id);
    setOrganizerView("book");
    setSelectedLeadId(null);
    window.history.replaceState(null, "", leadWorkspaceHref(search));
  };
  const changeOrganizerView = (next: OrganizerView) => {
    if (next === "list" || next === organizerView) {
      cancelSelection();
      pendingBooking.current = null;
      setBookingClientPending(false);
      setOrganizerView(next);
      return;
    }
    void admitSelection(() => {
      pendingBooking.current = null;
      setBookingClientPending(false);
      setOrganizerView(next);
    });
  };

  const changeBooking = (changes: Partial<{ leadId: string; date: string }>) => {
    const next = { leadId: bookingLeadId, date: bookingDate, ...pendingBooking.current, ...changes };
    pendingBooking.current = next;
    if (changes.date !== undefined && changes.date !== bookingDate) setBookingTime("");
    setBookingClientPending(hostedReview);
    void admitSelection(() => {
      setBookingLeadId(next.leadId);
      setBookingDate(next.date);
      pendingBooking.current = null;
      setBookingClientPending(false);
    });
  };

  const saveLeadWork = () => {
    if (!selectedLead || !noteDraft.trim()) { setWorkMessage("Write a note before saving this update."); return; }
    const now = new Date().toISOString();
    const entry: LeadWorkEntry = { id: crypto.randomUUID(), leadId: selectedLead.id, createdAt: now, kind: "Note", detail: noteDraft.trim() };
    appendLeadWorkEntry(entry);
    setWorkEntries((current) => [entry, ...current]);
    const nextDueAt = followUpDraft ? new Date(followUpDraft).toISOString() : selectedLead.contactDueAt;
    const updatedLead = { ...selectedLead, leadNotes: entry.detail, lastActivity: "Note saved", lastUpdatedAt: now, nextAction: nextActionDraft.trim() || selectedLead.nextAction, contactDueAt: nextDueAt, contactScheduleSetAt: nextDueAt !== selectedLead.contactDueAt ? now : selectedLead.contactScheduleSetAt };
    setLeadRecords((current) => current.map((lead) => lead.id === selectedLead.id ? updatedLead : lead));
    if (updatedLead.leadStatus === "Qualified") saveQualifiedLead(updatedLead);
    setNoteDraft("");
    setWorkMessage("Lead update saved.");
  };

  const saveMissedReason = () => {
    if (!selectedMissedReview || !missReasonDraft.trim()) { setWorkMessage("Add the reason for the missed contact time."); return; }
    const updated = loadMissedContactReviews().map((item) => item.id === selectedMissedReview.id ? { ...item, reason: missReasonDraft.trim(), submittedAt: new Date().toISOString(), status: "Pending management review" as const } : item);
    saveMissedContactReviews(updated);
    setMissedReviews(updated);
    const entry: LeadWorkEntry = { id: crypto.randomUUID(), leadId: selectedMissedReview.leadId, createdAt: new Date().toISOString(), kind: "Missed Deadline", detail: `Rep reason submitted for management review: ${missReasonDraft.trim()}` };
    appendLeadWorkEntry(entry);
    setWorkEntries((current) => [entry, ...current]);
    setMissReasonDraft("");
    setWorkMessage("Reason sent for management review.");
  };

  const saveCall = () => {
    if (!selectedLead || repStatus(selectedLead.leadStatus) !== "Working On It" || callDraft !== (selectedLead.callAttempt ?? 0) + 1 || callDraft > 10) return;
    const now = new Date().toISOString();
    const updated = { ...selectedLead, callAttempt: callDraft, lastContactAt: callOutcome === "Spoke with client" ? now : selectedLead.lastContactAt, lastUpdatedAt: now, lastActivity: `Call ${callDraft} · ${callOutcome}` };
    setLeadRecords((current) => current.map((lead) => lead.id === selectedLead.id ? updated : lead));
    const entry: LeadWorkEntry = { id: crypto.randomUUID(), leadId: selectedLead.id, createdAt: now, kind: "Call", detail: `Call ${callDraft} · ${callOutcome} (rep recorded)` };
    appendLeadWorkEntry(entry);
    setWorkEntries((current) => [entry, ...current]);
    setCallDraft(Math.min(callDraft + 1, 10));
    setWorkMessage(`Call ${callDraft} saved. ${selectedMissedReview?.status === "Reason needed" ? "Add a reason for the missed contact time below." : ""}`);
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
    if (bookingClientPending || !bookingLeadId || !bookingDate || !bookingTime || blockedMeetingSlots.has(bookingTime)) return;
    const bookedAt = new Date(`${bookingDate}T${bookingTime}:00`).toISOString();
    const bookedLead = leadRecords.find((lead) => lead.id === bookingLeadId);
    if (bookedLead?.leadStatus === "Qualified") saveQualifiedLead({ ...bookedLead, bookDateTime: bookedAt });
    setLeadRecords((current) => current.map((lead) => lead.id === bookingLeadId ? {
      ...lead,
      bookDateTime: bookedAt,
      lastActivity: "Meeting booked",
      lastUpdatedAt: new Date().toISOString(),
      nextAction: `Meeting · ${dateTimeFormatter.format(new Date(bookedAt))}`,
    } : lead));
    const entry: LeadWorkEntry = { id: crypto.randomUUID(), leadId: bookingLeadId, createdAt: new Date().toISOString(), kind: "Meeting", detail: `Meeting booked for ${fullDateTime.format(new Date(bookedAt))}` };
    appendLeadWorkEntry(entry);
    setWorkEntries((current) => [entry, ...current]);
    setBookingTime("");
  };

  const bookedLeads = useMemo(
    () => filteredLeads.filter((lead) => lead.bookDateTime).sort((a, b) => new Date(a.bookDateTime!).getTime() - new Date(b.bookDateTime!).getTime()),
    [filteredLeads],
  );

  const calendarDays = useMemo(() => {
    const monthStart = new Date(`${bookingDate.slice(0, 7)}-01T00:00:00`);
    const leadingDays = (monthStart.getDay() + 6) % 7;
    const daysInMonth = new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 0).getDate();
    return Array.from({ length: 42 }, (_, index) => {
      const day = index - leadingDays + 1;
      if (day < 1 || day > daysInMonth) return null;
      return new Date(monthStart.getFullYear(), monthStart.getMonth(), day);
    });
  }, [bookingDate]);

  const upcomingMeetings = useMemo(() => {
    const start = Date.now();
    const end = meetingRange === "next-day"
      ? start + 24 * 60 * 60 * 1000
      : meetingRange === "next-7"
        ? start + 7 * 24 * 60 * 60 * 1000
        : meetingRange === "next-14"
          ? start + 14 * 24 * 60 * 60 * 1000
          : new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0, 23, 59, 59).getTime();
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
        <CrmSidebarNav active="rep-leads" activeClass={base.active} view="rep" previewRep={signedInRep} />
        <section className={base.supportCard}>
          <span>Your Focus</span>
          <strong>Make the connection count.</strong>
          <p>Open the client, use the notes, and keep the next contact clear.</p>
        </section>
        <div className={base.userCard}>
          <b>{signedInRep.slice(0, 2).toUpperCase()}</b><div><strong>{signedInRep}</strong><span>Sales Representative</span></div>
        </div>
      </aside>

      <section className={base.workspace}>
        <div className={base.content}>
          <div className={base.breadcrumb}>Leads <b>›</b> {selectedLead ? selectedLead.clientName : "My Leads"}</div>

          <section className={`${base.hero} ${styles.repHero}`}>
            <div>
              <span className={base.kicker}>Your Allocated Leads</span>
              <h1>{selectedLead ? selectedLead.clientName : "Start the Conversation."}</h1>
              <p>{selectedLead ? `${selectedLead.id} · ${repStatus(selectedLead.leadStatus)} · ${leadLocation(selectedLead)}` : "Find the client, understand the latest update and make the next contact. Only your leads appear here."}</p>
            </div>
            {!selectedLead && <div className={styles.heroStats}><span>TOTAL LEADS</span><strong>{myLeads.length}</strong></div>}
          </section>

          <section className={`${base.registerCard} ${styles.workCard}`}>
            {selectedLead ? <LeadWorkView lead={selectedLead} entries={selectedEntries} missedReview={selectedMissedReview} missReasonDraft={missReasonDraft} callDraft={callDraft} callOutcome={callOutcome} noteDraft={noteDraft} nextActionDraft={nextActionDraft} followUpDraft={followUpDraft} message={workMessage} onMissReasonChange={setMissReasonDraft} onSaveMissReason={saveMissedReason} onCallChange={setCallDraft} onCallOutcomeChange={setCallOutcome} onSaveCall={saveCall} onNoteChange={setNoteDraft} onNextActionChange={setNextActionDraft} onFollowUpChange={setFollowUpDraft} onSave={saveLeadWork} onStatusChange={(next) => moveLead(selectedLead.id, next)} onBack={closeLead} onBook={() => openBooking(selectedLead)} /> : <>
            <div className={base.registerHeading}>
              <div><span>My Lead View</span><h2>Clients Ready for Your Attention</h2></div>
              <div className={styles.headingActions}>
                <div className={styles.organizerTabs} role="tablist" aria-label="Lead organizer view">
                  <button type="button" role="tab" aria-selected={organizerView === "list"} className={organizerView === "list" ? styles.activeOrganizerTab : ""} onClick={() => changeOrganizerView("list")}>List View</button>
                  <button type="button" role="tab" aria-selected={organizerView === "kanban"} className={organizerView === "kanban" ? styles.activeOrganizerTab : ""} onClick={() => changeOrganizerView("kanban")}>Kanban View</button>
                  <button type="button" role="tab" aria-selected={organizerView === "calendar"} className={organizerView === "calendar" ? styles.activeOrganizerTab : ""} onClick={() => changeOrganizerView("calendar")}>▦ Calendar</button>
                  <button type="button" role="tab" aria-selected={organizerView === "meetings"} className={organizerView === "meetings" ? styles.activeOrganizerTab : ""} onClick={() => changeOrganizerView("meetings")}>Upcoming Meetings</button>
                  <button type="button" role="tab" aria-selected={organizerView === "book"} className={organizerView === "book" ? styles.activeOrganizerTab : ""} onClick={() => changeOrganizerView("book")}>Book a Meeting</button>
                </div>
                <Link href="/lead-creation?mode=rep" className={`${base.createButton} ${styles.createOwnLead}`}><span>＋</span>Create Own Lead</Link>
              </div>
            </div>

            {missedNotifications.length > 0 && <div className={styles.missedNotifications} role="status"><strong>{missedNotifications.length} missed contact {missedNotifications.length === 1 ? "notification" : "notifications"}</strong><span>A contact time passed. Open the lead to record the reason for review.</span><button type="button" onClick={() => { const lead = myLeads.find((item) => item.id === missedNotifications[0].leadId); if (lead) openLead(lead); }}>Open latest →</button></div>}

            <div className={styles.statusOverview} aria-label="Lead status totals">{kanbanStages.map((stage) => <button key={stage} type="button" aria-pressed={appliedStatus === stage} className={appliedStatus === stage ? styles.activeStatusCard : ""} onClick={() => applyLeadFilters(() => setAppliedStatus((current) => current === stage ? "All" : stage as LeadFilterStatus))}><span>{stage}</span><strong>{statusCounts[stage]}</strong></button>)}</div>
            <div className={base.viewTabs} role="tablist" aria-label="My lead view">
              {(["All My Leads", "Residential", "Commercial", "Need Attention"] as const).map((option) => (
                <button key={option} type="button" role="tab" aria-selected={view === option} className={view === option ? base.activeTab : ""} onClick={() => applyLeadFilters(() => setView(option))}>
                  {option}
                </button>
              ))}
            </div>

            <div className={styles.toolbar}>
              <label className={`${base.searchField} ${styles.searchField}`}>
                <span>Search My Leads</span>
                <div><b>⌕</b><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Name, date, phone or location" /></div>
              </label>
              <label className={styles.dateField}><span>Month</span><select value={month} onChange={(event) => { const next = event.target.value; applyLeadFilters(() => setMonth(next)); }}><option value="All">All Months</option>{Array.from({ length: 12 }, (_, index) => <option key={index} value={String(index + 1)}>{new Intl.DateTimeFormat("en-AU", { month: "long" }).format(new Date(2026, index, 1))}</option>)}</select></label>
              <label className={styles.dateField}><span>Year</span><select value={year} onChange={(event) => { const next = event.target.value; applyLeadFilters(() => setYear(next)); }}><option value="All">All Years</option>{availableYears.map((option) => <option key={option}>{option}</option>)}</select></label>
              <label className={styles.dateField}><span>Created From</span><input type="date" value={dateFrom} onChange={(event) => setDateFrom(event.target.value)} /></label>
              <label className={styles.dateField}><span>Created To</span><input type="date" value={dateTo} onChange={(event) => setDateTo(event.target.value)} /></label>
              <button type="button" className={styles.searchButton} onClick={applySearch}>⌕ Search Leads</button>
              <button type="button" className={base.clearButton} onClick={clearFilters}>× Clear</button>
            </div>

            <div className={base.resultBar}>
              <span><b>{filteredLeads.length}</b> allocated {filteredLeads.length === 1 ? "lead" : "leads"} shown</span>
            </div>

            {organizerView === "book" ? <div className={styles.bookingView}>
              <header><div><span>BOOK A MEETING</span><h3>Choose an Available Time.</h3><p>Booked times are blocked immediately so you can confirm a genuine opening while speaking with the client.</p></div><button type="button" disabled={bookingClientPending} onClick={() => { if (bookingClientPending) return; const lead = myLeads.find((item) => item.id === bookingLeadId); if (lead) openLead(lead); }}>← Back to Lead</button></header>
              <div className={styles.bookingControls}>
                <label><span>Client</span><select aria-label="Client" value={bookingLeadId} onChange={(event) => changeBooking({ leadId: event.target.value })}>{myLeads.map((lead) => <option key={lead.id} value={lead.id}>{lead.clientName} · {lead.id}</option>)}</select></label>
                <label><span>Meeting Date</span><input type="date" aria-label="Meeting Date" value={bookingDate} min={new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date())} onChange={(event) => changeBooking({ date: event.target.value })} /></label>
              </div>
              <section className={styles.timeSlots} aria-label="Available meeting times">
                {meetingTimes.map((time) => { const bookedBy = blockedMeetingSlots.get(time); return <button key={time} type="button" disabled={bookingClientPending || Boolean(bookedBy)} className={bookingTime === time ? styles.selectedTime : ""} onClick={() => setBookingTime(time)}><strong>{new Intl.DateTimeFormat("en-AU", { hour: "numeric", minute: "2-digit" }).format(new Date(`${bookingDate}T${time}:00`))}</strong><span>{bookedBy ? `Booked · ${bookedBy}` : "Available"}</span></button>; })}
              </section>
              <footer><span>{bookingTime ? `${myLeads.find((lead) => lead.id === bookingLeadId)?.clientName} · ${dateFormatter.format(new Date(`${bookingDate}T00:00:00`))} at ${bookingTime}` : "Select an available time to continue."}</span><button type="button" disabled={bookingClientPending || !bookingTime} onClick={bookMeeting}>Confirm Meeting</button></footer>
            </div> : organizerView === "meetings" ? <div className={styles.meetingsView}>
              <div className={styles.meetingsHeading}><div><span>Upcoming Meetings</span><h3>Know Who You Are Speaking With Next.</h3></div></div>
              <div className={styles.meetingTabs} role="tablist" aria-label="Meeting timeframe">
                {([ ["next-day", "Next Day"], ["next-7", "Next 7 Days"], ["next-14", "Next 14 Days"], ["end-month", "End of Month"] ] as [MeetingRange, string][]).map(([range, label]) => <button key={range} type="button" role="tab" aria-selected={meetingRange === range} className={meetingRange === range ? styles.activeMeetingTab : ""} onClick={() => applyLeadFilters(() => setMeetingRange(range))}>{label}</button>)}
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
              <div className={styles.calendarReturnRow}><button type="button" className={styles.returnToClient} onClick={() => { if (hostedReview) return navigateHosted(); setOrganizerView("list"); window.history.replaceState(null, "", leadWorkspaceHref()); }}>← Back to Lead Management</button><span>Return to the lead register.</span></div>
              <div className={styles.calendarHeading}><div><span>Grid Calendar</span><h3>{new Intl.DateTimeFormat("en-AU", { month: "long", year: "numeric" }).format(new Date(`${bookingDate.slice(0, 7)}-01T00:00:00`))}</h3></div><p><b>Google Calendar sync point</b> · Booked leads appear here and will sync when the approved connection is enabled.</p></div>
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
                      <button type="button" onClick={() => openLead(lead)}>{lead.clientName}</button>
                      <Link href={`/client-profile?leadId=${lead.id}&activity=open`}>Activity</Link>
                    </article>)}
                  </section>;
                })}
              </div>
            </div> : organizerView === "kanban" ? <>
              <div className={styles.kanbanArchiveControl}><span>Earlier completed leads stay saved.</span><label>Bring back stage <select aria-label="Bring back stage" value={kanbanClosedView} onChange={(event) => {
                const next = event.target.value as KanbanClosedView;
                applyLeadFilters(() => { setKanbanClosedView(next); setAppliedStatus("All"); });
              }}><option value="current">Current month only</option><option value="Qualified">Qualified history</option><option value="Nurture">Nurture history</option><option value="Rejected">Rejected history</option><option value="all">All history</option></select></label></div>
              <div ref={kanbanTopScroll} className={styles.topHorizontalScroll} aria-label="Scroll Kanban horizontally" onScroll={(event) => { if (kanbanBodyScroll.current) kanbanBodyScroll.current.scrollLeft = event.currentTarget.scrollLeft; }}><div style={{ width: 1340 }} /></div>
              <div ref={kanbanBodyScroll} className={styles.kanbanWrap} aria-label="Lead approval Kanban" onScroll={(event) => { if (kanbanTopScroll.current) kanbanTopScroll.current.scrollLeft = event.currentTarget.scrollLeft; }}>
              {kanbanStages.map((stage) => {
                const stageLeads = filteredLeads.filter((lead) => repStatus(lead.leadStatus) === stage && (stage === "New Lead" || stage === "Working On It" || isCurrentStageMonth(lead) || kanbanClosedView === "all" || kanbanClosedView === stage));
                return <section key={stage} className={`${styles.kanbanColumn} ${stage === "Rejected" ? styles.rejectedColumn : ""} ${keyLeadStatuses.has(stage) ? styles.keyStageColumn : ""}`}>
                  <header><span>{stage}</span><b>{stageLeads.length}</b></header>
                  <div>
                    {stageLeads.map((lead) => <article key={lead.id} className={lead.bookDateTime ? styles.bookedCard : ""}>
                      {lead.bookDateTime && <span className={styles.bookedBadge}>▦ Booked</span>}
                      <button type="button" onClick={() => openLead(lead)}>{lead.clientName}</button>
                      <small>{lead.id} · {lead.siteType}</small>
                      <a href={`tel:${lead.contact}`}>{lead.contact}</a>
                      <p>{lead.leadNotes}</p>
                      <dl><div><dt>Source</dt><dd>{lead.leadSource}</dd></div><div><dt>Bill Amount</dt><dd>{lead.billAmount !== undefined ? `$${lead.billAmount.toLocaleString("en-AU")}` : "Not Given"}</dd></div><div><dt>Documents Given</dt><dd>{lead.documentsGiven ?? 0}</dd></div></dl>
                      <strong>{lead.nextAction}</strong>
                      {stage === "Working On It" && Boolean(lead.callAttempt) && <small>Call {lead.callAttempt} of 10</small>}
                      <Link className={styles.openActivityButton} href={`/client-profile?leadId=${lead.id}&activity=open`}>Open Activity Log →</Link>
                      <label><span>Move Stage</span><select value={repStatus(lead.leadStatus)} onChange={(event) => moveLead(lead.id, event.target.value as LeadStatus)}>{kanbanStages.map((option) => <option key={option} value={option}>{option}</option>)}</select></label>
                    </article>)}
                    {!stageLeads.length && <p className={styles.emptyColumn}>No leads</p>}
                  </div>
                </section>;
              })}
            </div></> : <>
              <div ref={registerTopScroll} className={styles.topHorizontalScroll} aria-label="Scroll lead register horizontally" onScroll={(event) => { if (registerBodyScroll.current) registerBodyScroll.current.scrollLeft = event.currentTarget.scrollLeft; }}><div style={{ width: 1320 }} /></div>
              <div ref={registerBodyScroll} className={styles.leadRegister} role="table" aria-label="My lead register" onScroll={(event) => { if (registerTopScroll.current) registerTopScroll.current.scrollLeft = event.currentTarget.scrollLeft; }}>
              <div className={styles.leadRegisterHead} role="row"><span>Client / Contact</span><span>Lead Status</span><span>Source</span><span>Created</span><span>Latest Update</span><span>View Lead</span></div>
              {filteredLeads.map((lead) => {
                const lastSavedAt = lead.lastUpdatedAt || lead.statusChangedAt || lead.leadCreationDate;
                const latestMiss = missedReviews.filter((item) => item.leadId === lead.id).sort((a, b) => Date.parse(b.detectedAt) - Date.parse(a.detectedAt))[0];
                const latestUpdate = getLeadLatestUpdate(lastSavedAt, latestMiss?.detectedAt);
                return <article key={lead.id} role="row" className={lead.bookDateTime ? styles.bookedLeadRow : ""}>
                <div className={styles.leadClientCell}><div className={styles.leadIdentity}><strong>{lead.clientName}</strong><small>{lead.id} · {leadLocation(lead)}</small></div><div className={styles.leadContactIcons}><a href={`tel:${lead.contact}`} aria-label={`Call ${lead.clientName}`} title="Call">☎</a><a href={contactHref(lead.contact, "sms")} aria-label={`SMS ${lead.clientName}`} title="SMS">▣</a>{lead.email ? <a href={`mailto:${lead.email}`} aria-label={`Email ${lead.clientName}`} title="Email">✉</a> : <span title="Email not recorded">✉</span>}<a href={contactHref(lead.contact, "whatsapp")} aria-label={`WhatsApp ${lead.clientName}`} title="WhatsApp">◉</a><button type="button" onClick={() => openLead(lead)} aria-label={`Open ${lead.clientName} location`} title={leadLocation(lead)}>⌖</button></div></div>
                <span className={styles.leadStatusBadge}>{repStatus(lead.leadStatus)}{Boolean(lead.callAttempt) && repStatus(lead.leadStatus) === "Working On It" ? ` · Call ${lead.callAttempt}` : ""}</span>
                <span className={styles.leadSourceBadge} title={lead.leadSource}>{lead.leadSource}</span>
                <time className={styles.leadDate}>{fullDateTime.format(new Date(lead.leadCreationDate))}</time>
                <div className={styles.latestUpdate}>{latestUpdate.missed ? <span className={`${styles.leadDate} ${styles.latestMissed}`}>Missed contact time</span> : <time className={styles.leadDate}>{fullDateTime.format(new Date(latestUpdate.at))}</time>}</div>
                <button type="button" className={styles.viewLeadButton} onClick={() => openLead(lead)}>View Lead →</button>
              </article>})}
              {!filteredLeads.length && <div className={base.emptyState}><strong>No leads match this search.</strong><span>Clear the filters and try again.</span></div>}
            </div></>}
            </>}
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

function LeadWorkView({ lead, entries, missedReview, missReasonDraft, callDraft, callOutcome, noteDraft, nextActionDraft, followUpDraft, message, onMissReasonChange, onSaveMissReason, onCallChange, onCallOutcomeChange, onSaveCall, onNoteChange, onNextActionChange, onFollowUpChange, onSave, onStatusChange, onBack, onBook }: {
  lead: LeadSummary; entries: LeadWorkEntry[]; missedReview: MissedContactReview | null; missReasonDraft: string; callDraft: number; callOutcome: string; noteDraft: string; nextActionDraft: string; followUpDraft: string; message: string;
  onMissReasonChange: (value: string) => void; onSaveMissReason: () => void; onCallChange: (value: number) => void; onCallOutcomeChange: (value: string) => void; onSaveCall: () => void;
  onNoteChange: (value: string) => void; onNextActionChange: (value: string) => void; onFollowUpChange: (value: string) => void;
  onSave: () => void; onStatusChange: (value: LeadStatus) => void; onBack: () => void; onBook: () => void;
}) {
  return <div className={styles.leadWork}>
    <header className={styles.leadWorkHeader}><button type="button" onClick={onBack}>← Back to Lead Management</button><div><span>LEAD WORKSPACE</span><h2>{lead.clientName}</h2><p>Created {fullDate.format(new Date(lead.leadCreationDate))} · {lead.leadSource}</p></div><strong>{repStatus(lead.leadStatus)}</strong></header>
    <nav className={styles.leadWorkLinks} aria-label="Lead actions">
      <a href={`tel:${lead.contact}`} title="Call">☎ Call</a>
      <a href={contactHref(lead.contact, "sms")} title="SMS">▣ SMS</a>
      {lead.email && <a href={`mailto:${lead.email}`} title="Email">✉ Email</a>}
      <a href={contactHref(lead.contact, "whatsapp")} title="WhatsApp">◉ WhatsApp</a>
      <Link href={`/client-profile?leadId=${encodeURIComponent(lead.id)}&from=rep-leads`}>◆ Client Profile</Link>
      <button type="button" onClick={onBook}>▦ Book in Calendar</button>
    </nav>
    <div className={styles.leadWorkGrid}>
      <section className={styles.leadWorkMain}>
        <header><span>WORK THIS LEAD</span><h3>Record the conversation and next step.</h3></header>
        <div className={styles.leadWorkFields}>
          <label><span>Lead Status</span><select value={repStatus(lead.leadStatus)} onChange={(event) => onStatusChange(event.target.value as LeadStatus)}>{kanbanStages.map((stage) => <option key={stage}>{stage}</option>)}</select></label>
          <label><span>Next Action</span><input value={nextActionDraft} onChange={(event) => onNextActionChange(event.target.value)} placeholder="What needs to happen next?" /></label>
          <label><span>Follow-up Date &amp; Time</span><input type="datetime-local" value={followUpDraft} onChange={(event) => onFollowUpChange(event.target.value)} /></label>
        </div>
        {repStatus(lead.leadStatus) === "Working On It" && <div className={styles.callWork}><div><span>CALL PROGRESS</span><strong>Working On It</strong><small>Call number is tracked here; the lead status stays Working On It.</small></div><label>Call <select value={callDraft} onChange={(event) => onCallChange(Number(event.target.value))}>{Array.from({ length: 10 }, (_, index) => index + 1).map((attempt) => <option key={attempt} value={attempt} disabled={attempt !== (lead.callAttempt ?? 0) + 1}>Call {attempt}</option>)}</select></label><label>Outcome <select value={callOutcome} onChange={(event) => onCallOutcomeChange(event.target.value)}><option>No answer</option><option>Left message</option><option>Spoke with client</option></select></label><button type="button" disabled={(lead.callAttempt ?? 0) >= 10} onClick={onSaveCall}>Save Call</button></div>}
        <label className={styles.leadNoteField}><span>Conversation Notes / Summary</span><textarea value={noteDraft} onChange={(event) => onNoteChange(event.target.value)} placeholder="What did the client say? Record their needs, questions and your next commitment." /></label>
        <div className={styles.leadSaveRow}><p role="status">{message || "A saved note becomes part of this lead’s history."}</p><button type="button" onClick={onSave}>Save Lead Update</button></div>
        {repStatus(lead.leadStatus) === "Qualified" && <div className={styles.qualifiedNotice}><strong>Qualified prospect</strong><span>This client is ready for Deal Management. Proposal, design and pricing work starts there.</span><Link href="/deals">Open Deals →</Link></div>}
        <section className={styles.leadHistory}><header><span>LEAD HISTORY</span><h3>Latest updates first</h3></header>{entries.length ? entries.map((entry) => <article key={entry.id} className={entry.kind === "Missed Deadline" ? styles.missedHistoryEntry : ""}><time>{fullDateTime.format(new Date(entry.createdAt))}</time><strong>{entry.kind === "Missed Deadline" ? "Missed contact time" : entry.kind}</strong><div><p>{entry.detail}</p>{entry.kind === "Missed Deadline" && missedReview?.status === "Reason needed" && entry.detail.includes(fullDateTime.format(new Date(missedReview.dueAt))) && <div className={styles.missedReasonInline}><textarea value={missReasonDraft} onChange={(event) => onMissReasonChange(event.target.value)} placeholder="Why was this contact time missed?" aria-label="Reason for missed contact" /><button type="button" onClick={onSaveMissReason}>Send Reason for Review</button></div>}</div></article>) : <p className={styles.emptyHistory}>No updates saved yet. The original lead summary is shown alongside.</p>}</section>
      </section>
      <aside className={styles.leadWorkAside}><span>CLIENT SNAPSHOT</span><dl><div><dt>Phone</dt><dd>{lead.contact}</dd></div><div><dt>Email</dt><dd>{lead.email || "Not recorded"}</dd></div><div><dt>Location</dt><dd>{leadLocation(lead)}</dd></div><div><dt>{CLIENT_TYPE_LABEL}</dt><dd>{lead.siteType}</dd></div><div><dt>Lead Source</dt><dd>{lead.leadSource}</dd></div><div><dt>Next Action</dt><dd>{lead.nextAction || "Not set"}</dd></div><div><dt>Meeting</dt><dd>{lead.bookDateTime ? fullDateTime.format(new Date(lead.bookDateTime)) : "Not booked"}</dd></div></dl><div><span>LATEST LEAD SUMMARY</span><p>{lead.leadNotes || "No summary recorded."}</p></div></aside>
    </div>
  </div>;
}
