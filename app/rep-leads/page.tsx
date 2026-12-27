"use client";

import { ClientRegisterBack } from "@/components/client-register-back";

import { CrmScrollArea } from "@/components/crm-scroll-area";
import { registerMonths, registerYears, sydneyRecordDate } from "@/lib/register-period";
import { prospectRegisterStatus } from "@/lib/client-register";
import { buildLeadWorkQueue, workQueueSections, type WorkQueueEntry } from "@/lib/leads/lead-management";
import { CLIENT_TYPE_LABEL, clientTypes } from "@/lib/leads/lead-management";

import Image from "next/image";
import { useReviewAdmission } from "@/lib/hosting/browser-admission";
import Link from "@/components/review-link";
import { hostedReview } from "@/lib/hosting/profile";
import { CrmSidebarNav } from "@/components/crm-sidebar-nav";
import { useEffect, useMemo, useRef, useState } from "react";
import { applyLeadReactivation, loadReactivationEvents, previewRepName } from "@/lib/reactivation";
import {
  getLeadLatestUpdate,
  isContactDateOnly,
  leadContactWindows,
  lateContactDelay,
  sydneyContactTime,
  LeadSiteType,
  LeadStatus,
  LeadSummary,
  visibleLeadsForViewer,
} from "@/lib/leads/lead-management";
import { appendLeadWorkEntry, LeadWorkEntry, loadCreatedRepLeads, loadLeadWorkEntries, loadMissedContactReviews, loadRepWorkspace, MissedContactReview, recordedLeadCalls, saveMissedContactReviews, saveQualifiedLead, saveRepWorkspace, uniqueLeadWorkEntries } from "@/lib/leads/rep-workspace-storage";
import { syncMissedLeadContacts } from "@/lib/leads/missed-contact";
import base from "../lead-management/lead-management.module.css";
import styles from "./rep-leads.module.css";

const defaultPreviewRep = "Jack";
const queuePreviewLimit = 5;
const missedPanel = "Missed Contact Notifications";
const pendingActionsPanel = "Actions Pending";
const pendingNotificationsCategory = "Pending Notifications";
const actionCategories = [...workQueueSections, pendingNotificationsCategory] as const;
type QueueCategory = typeof actionCategories[number];
const completedActionsPanel = "Actions Completed";
type QueueTableRow = Pick<WorkQueueEntry, "action" | "at"> & { id?: string; lead?: LeadSummary; missedReviewId?: string };
const leadStages = ["New Lead", "Working On It", "Qualified", "Nurture", "Rejected"] as const;
const statusFilters = ["All", ...leadStages] as const;
const allMonths = registerMonths.map(({ value }) => value);
const reviewedStatuses = new Set<LeadStatus>(["Qualified", "Nurture", "Rejected"]);
type PendingStatus = { leadId: string; from: LeadStatus; to: LeadStatus };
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

type OrganizerView = "list" | "queue" | "book";
type LeadFilterStatus = typeof statusFilters[number];
const fullDate = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "long", year: "numeric", timeZone: "Australia/Sydney" });
const fullDateTime = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Australia/Sydney" });
const dateTimeInput = new Intl.DateTimeFormat("sv-SE", { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Australia/Sydney" });
function toDateTimeInput(value: string) { return dateTimeInput.format(new Date(value)).replace(" ", "T"); }
function repStatus(status: LeadStatus): Exclude<LeadFilterStatus, "All"> {
  if (status === "Qualified") return "Qualified";
  if (status === "Assigned") return "New Lead";
  if (status === "Nurture" || status === "Rejected" || status === "New Lead") return status;
  return "Working On It";
}
function prospectStatusLabel(status: LeadStatus) {
  const stage = repStatus(status);
  return stage === "Qualified" ? "Qualified" : prospectRegisterStatus[stage];
}

function repCalendarHref(rep: string) {
  return "/rep-dashboard?" + new URLSearchParams({ rep, workspace: "calendar" });
}

function leadLocation(lead: LeadSummary) { return lead.location?.trim() || "Location not recorded"; }
const meetingTimes = ["08:00", "08:30", "09:00", "09:30", "10:00", "10:30", "11:00", "11:30", "12:00", "12:30", "13:00", "13:30", "14:00", "14:30", "15:00", "15:30", "16:00", "16:30", "17:00", "17:30", "18:00", "18:30", "19:00"];

export default function RepLeadViewPage() {
  const { open: admitSelection, cancel: cancelSelection } = useReviewAdmission();
  const [signedInRep, setSignedInRep] = useState(defaultPreviewRep);
  const [query, setQuery] = useState("");
  const [clientType, setClientType] = useState<LeadSiteType | "">("");
  const [draftClientType, setDraftClientType] = useState<LeadSiteType | "">("");
  const [needsAttention, setNeedsAttention] = useState(false);
  const [openQueuePanel, setOpenQueuePanel] = useState<typeof missedPanel | typeof pendingActionsPanel | typeof completedActionsPanel | null>(null);
  const [queueCategory, setQueueCategory] = useState<QueueCategory | null>(null);
  const [organizerView, setOrganizerView] = useState<OrganizerView>("list");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [pendingStatus, setPendingStatus] = useState<PendingStatus | null>(null);
  const [appliedStatus, setAppliedStatus] = useState<LeadFilterStatus>("All");
  const [months, setMonths] = useState(allMonths);
  const [draftMonths, setDraftMonths] = useState(allMonths);
  const monthPicker = useRef<HTMLDetailsElement>(null);
  const [year, setYear] = useState("");
  const [draftYear, setDraftYear] = useState("");
  const [registerReturn, setRegisterReturn] = useState<string | null>(null);
  const [selectedMissedId, setSelectedMissedId] = useState<string | null>(null);
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [workEntries, setWorkEntries] = useState<LeadWorkEntry[]>([]);
  const [noteDraft, setNoteDraft] = useState("");
  const [nextActionDraft, setNextActionDraft] = useState("");
  const [followUpDraft, setFollowUpDraft] = useState("");
  const [followUpDateOnly, setFollowUpDateOnly] = useState(false);
  const [workMessage, setWorkMessage] = useState("");
  const [callDraft, setCallDraft] = useState(1);
  const [callOutcome, setCallOutcome] = useState("No answer");
  const [missReasonDraft, setMissReasonDraft] = useState("");
  const [missedReviews, setMissedReviews] = useState<MissedContactReview[]>([]);
  const [clockTick, setClockTick] = useState(0);
  const [leadRecords, setLeadRecords] = useState<LeadSummary[]>([]);
  const [bookingLeadId, setBookingLeadId] = useState("");
  const [bookingFromQueue, setBookingFromQueue] = useState(false);
  const [bookingClientPending, setBookingClientPending] = useState(false);
  const [bookingDate, setBookingDate] = useState(() => new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()));
  const [bookingTime, setBookingTime] = useState("");
  const pendingBooking = useRef<{ leadId: string; date: string } | null>(null);
  const [workspaceLoaded, setWorkspaceLoaded] = useState(false);

  useEffect(() => {
    const locationParams = new URLSearchParams(window.location.search);
    const requestedView = locationParams.get("view");
    setRegisterReturn(locationParams.get("registerReturn"));
    setSelectedMissedId(locationParams.get("missedReviewId"));
    if (requestedView === "calendar" || requestedView === "meetings") {
      window.location.replace(repCalendarHref(previewRepName(locationParams.get("rep"))));
      return;
    }
    if (requestedView === "queue" || requestedView === "kanban") setOrganizerView("queue");
    if (requestedView === "book") {
      setOrganizerView("book");
      setBookingFromQueue(locationParams.get("returnView") === "queue");
    }
    const requestedLeadId = new URLSearchParams(window.location.search).get("leadId");
    if (requestedLeadId && requestedView === "book") setBookingLeadId(requestedLeadId);
    else if (requestedLeadId) setSelectedLeadId(requestedLeadId);
    const rep = previewRepName(new URLSearchParams(window.location.search).get("rep"));
    const stored = loadRepWorkspace();
    const events = loadReactivationEvents();
    const unique = new Map(loadCreatedRepLeads().map((lead) => [lead.id, lead]));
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
    const tick = () => setClockTick((current) => current + 1);
    const now = Date.now();
    const nextCutoff = Math.min(...leadRecords.flatMap((lead) =>
      leadContactWindows(lead).map(({ endsAt }) => endsAt).filter((endsAt) => endsAt > now),
    ));
    const id = window.setTimeout(tick, Math.min(60_000, nextCutoff - now));
    window.addEventListener("focus", tick);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener("focus", tick);
    };
  }, [leadRecords, clockTick]);

  useEffect(() => {
    if (!workspaceLoaded) return;
    const result = syncMissedLeadContacts(leadRecords, new Date());
    setMissedReviews(result.reviews);
    if (result.addedEntries.length) setWorkEntries((current) => [...result.addedEntries, ...current]);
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
    const savedFollowUp = lead.contactDueAt ?? "";
    const dateOnly = isContactDateOnly(savedFollowUp);
    setFollowUpDateOnly(dateOnly);
    setFollowUpDraft(dateOnly ? savedFollowUp : savedFollowUp ? toDateTimeInput(savedFollowUp) : "");
  }, [selectedLeadId, workspaceLoaded]);

  const myLeads = useMemo(
    () => leadRecords,
    [leadRecords],
  );
  const selectedLead = myLeads.find((lead) => lead.id === selectedLeadId) ?? null;
  const selectedEntries = uniqueLeadWorkEntries(workEntries.filter((entry) => entry.leadId === selectedLeadId).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)));
  const repMissedReviews = useMemo(() => missedReviews.filter((item) => item.leadOwner === signedInRep), [missedReviews, signedInRep]);
  const missedNotifications = useMemo(() => repMissedReviews.filter((item) => item.status === "Reason needed"), [repMissedReviews]);
  const selectedMissedReview = missedNotifications.find((item) => item.leadId === selectedLeadId && item.id === selectedMissedId)
    ?? missedNotifications.find((item) => item.leadId === selectedLeadId)
    ?? null;

  const matchingLeads = useMemo(() => {
    const search = appliedQuery.trim().toLowerCase();
    return myLeads.filter((lead) => {
      if (needsAttention && !missedNotifications.some((item) => item.leadId === lead.id)) return false;
      const created = new Date(lead.leadCreationDate);
      const createdDay = sydneyRecordDate(lead.leadCreationDate);
      if (months.length !== allMonths.length && !months.includes(createdDay.slice(5, 7))) return false;
      if (year && createdDay.slice(0, 4) !== year) return false;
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
  }, [appliedQuery, missedNotifications, months, myLeads, needsAttention, year]);
  const now = new Date();
  const queueEntries = organizerView === "queue" ? buildLeadWorkQueue(myLeads, now, recordedLeadCalls(workEntries)) : [];
  const leadsOfSelectedType = matchingLeads.filter((lead) => !clientType || lead.siteType === clientType);
  const filteredLeads = leadsOfSelectedType.filter((lead) => appliedStatus === "All" || repStatus(lead.leadStatus) === appliedStatus);
  const actionLeads = new Map(myLeads.map((lead) => [lead.id, lead]));
  const pendingReasonRows = missedNotifications.map((notice) => {
    const lead = actionLeads.get(notice.leadId);
    return { id: notice.id, lead, section: pendingNotificationsCategory, action: lead ? "Record missed contact reason" : "Missed contact time", at: notice.dueAt, missedReviewId: notice.id } as const;
  });
  const pendingActionRows = [...queueEntries, ...pendingReasonRows];
  const dueActionRows = queueCategory ? pendingActionRows.filter(({ section }) => section === queueCategory) : pendingActionRows;
  const completedActionRows: QueueTableRow[] = [];
  if (organizerView === "queue") {
    const today = sydneyRecordDate(now.toISOString());
    const actionNames: Partial<Record<LeadWorkEntry["kind"], string>> = { Call: "Call recorded", Meeting: "Meeting booked", Note: "Lead update saved", Status: "Lead status changed" };
    for (const entry of workEntries) {
      const lead = actionLeads.get(entry.leadId);
      if (!lead || sydneyRecordDate(entry.createdAt) !== today) continue;
      if (entry.actor && entry.actor !== signedInRep) continue;
      if (entry.kind === "Status" && !entry.actor && !entry.detail.endsWith(" · " + signedInRep)) continue;
      const action = actionNames[entry.kind];
      if (action) completedActionRows.push({ id: entry.id, lead, action, at: entry.createdAt });
    }
    for (const review of repMissedReviews) {
      const lead = actionLeads.get(review.leadId);
      if (lead && review.status !== "Reason needed" && sydneyRecordDate(review.submittedAt) === today) {
        completedActionRows.push({ id: review.id, lead, action: "Missed contact reason submitted", at: review.submittedAt });
      }
    }
    completedActionRows.sort((left, right) => Date.parse(right.at ?? "") - Date.parse(left.at ?? ""));
  }
  const queuePanelRows = openQueuePanel === missedPanel ? repMissedReviews.map((notice) => {
    const lead = myLeads.find((item) => item.id === notice.leadId);
    const late = notice.lateContactAt ?? notice.lateAttemptAt;
    const status = notice.status === "Reason needed" && lead ? "Record missed contact reason" : notice.status;
    const action = late ? status + " · " + (notice.lateContactAt ? "Reached " : "Attempted ") + lateContactDelay(notice.dueAt, late) : status;
    return { id: notice.id, lead, action, at: notice.dueAt, missedReviewId: notice.status === "Reason needed" ? notice.id : undefined };
  }) : openQueuePanel === pendingActionsPanel ? dueActionRows : completedActionRows;
  const clientTypeCounts = Object.fromEntries(clientTypes.map((type) => [type, matchingLeads.filter((lead) => lead.siteType === type && (appliedStatus === "All" || repStatus(lead.leadStatus) === appliedStatus)).length]));
  const statusCounts = Object.fromEntries(statusFilters.map((stage) => [stage, leadsOfSelectedType.filter((lead) => stage === "All" || repStatus(lead.leadStatus) === stage).length]));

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
    if (!draftMonths.length) return;
    if (monthPicker.current) monthPicker.current.open = false;
    applyLeadFilters(() => {
      setAppliedQuery(query);
      setClientType(draftClientType);
      setMonths(draftMonths);
      setYear(draftYear);
    });
  };

  const clearFilters = () => {
    if (monthPicker.current) monthPicker.current.open = false;
    setQuery("");
    setDraftClientType("");
    setDraftMonths(allMonths);
    setDraftYear("");
    applyLeadFilters(() => {
      setNeedsAttention(false);
      setAppliedQuery("");
      setAppliedStatus("All");
      setClientType("");
      setMonths(allMonths);
      setYear("");
    });
  };

  const moveLead = (leadId: string, nextStatus: LeadStatus) => {
    const lead = leadRecords.find((row) => row.id === leadId);
    if (!lead || repStatus(lead.leadStatus) === nextStatus) return;
    const now = new Date().toISOString();
    const updated = { ...lead, leadStatus: nextStatus, statusChangedAt: now, lastUpdatedAt: now, lastActivity: `Status changed to ${prospectStatusLabel(nextStatus)}` };
    setLeadRecords((current) => current.map((row) => row.id === leadId ? updated : row));
    const entry: LeadWorkEntry = { id: crypto.randomUUID(), leadId, createdAt: now, kind: "Status", actor: signedInRep, detail: `${prospectStatusLabel(lead.leadStatus)} → ${prospectStatusLabel(nextStatus)} · ${signedInRep}` };
    appendLeadWorkEntry(entry);
    setWorkEntries((current) => [entry, ...current]);
    saveQualifiedLead(updated);
  };

  const requestLeadStatus = (lead: LeadSummary, to: LeadStatus) => {
    const from = repStatus(lead.leadStatus);
    if (from === to) return;
    if (reviewedStatuses.has(from) || reviewedStatuses.has(to)) {
      setPendingStatus({ leadId: lead.id, from, to });
    } else {
      moveLead(lead.id, to);
    }
  };

  const pendingLead = leadRecords.find((lead) => lead.id === pendingStatus?.leadId);
  const leadWorkspaceHref = (search = "") => {
    const params = new URLSearchParams(search);
    params.set("rep", signedInRep);
    return `/rep-leads?${params}`;
  };
  const navigateHosted = (search = "") => {
    window.location.assign(leadWorkspaceHref(search));
  };
  const openLead = (lead: LeadSummary, missedReviewId?: string) => {
    setOpenQueuePanel(null);
    const fromQueue = organizerView === "queue" || (organizerView === "book" && bookingFromQueue);
    const params = new URLSearchParams({ leadId: lead.id });
    if (fromQueue) params.set("view", "queue");
    if (missedReviewId) params.set("missedReviewId", missedReviewId);
    setSelectedMissedId(missedReviewId ?? null);
    if (hostedReview) return navigateHosted(params.toString());
    setOrganizerView(fromQueue ? "queue" : "list");
    setSelectedLeadId(lead.id);
    setNoteDraft("");
    setNextActionDraft(lead.nextAction || "");
    const savedFollowUp = lead.contactDueAt ?? "";
    const dateOnly = isContactDateOnly(savedFollowUp);
    setFollowUpDateOnly(dateOnly);
    setFollowUpDraft(dateOnly ? savedFollowUp : savedFollowUp ? toDateTimeInput(savedFollowUp) : "");
    setWorkMessage("");
    setCallDraft(Math.min((lead.callAttempt ?? 0) + 1, 10));
    setCallOutcome("No answer");
    setMissReasonDraft("");
    window.history.replaceState(null, "", leadWorkspaceHref(params.toString()));
  };
  const closeLead = () => {
    const search = organizerView === "queue" ? "view=queue" : "";
    if (hostedReview) return navigateHosted(search);
    setSelectedLeadId(null);
    setWorkMessage("");
    window.history.replaceState(null, "", leadWorkspaceHref(search));
  };
  const openBooking = (lead: LeadSummary) => {
    const fromQueue = organizerView === "queue";
    const search = new URLSearchParams({ view: "book", leadId: lead.id });
    if (fromQueue) search.set("returnView", "queue");
    if (hostedReview) return navigateHosted(search.toString());
    setBookingFromQueue(fromQueue);
    setBookingLeadId(lead.id);
    setOrganizerView("book");
    setSelectedLeadId(null);
    window.history.replaceState(null, "", leadWorkspaceHref(search.toString()));
  };
  const changeOrganizerView = (next: OrganizerView) => {
    if (next === "list" || next === organizerView) {
      cancelSelection();
      pendingBooking.current = null;
      setBookingClientPending(false);
      setOrganizerView(next);
      window.history.replaceState(null, "", leadWorkspaceHref(next === "queue" ? "view=queue" : ""));
      return;
    }
    void admitSelection(() => {
      pendingBooking.current = null;
      setBookingClientPending(false);
      setOrganizerView(next);
      window.history.replaceState(null, "", leadWorkspaceHref(next === "queue" ? "view=queue" : ""));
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
    const time = followUpDraft && !followUpDateOnly ? sydneyContactTime(followUpDraft) : undefined;
    if (time !== undefined && !Number.isFinite(time)) { setWorkMessage("Enter a valid Sydney follow-up time."); return; }
    const now = new Date().toISOString();
    const entry: LeadWorkEntry = { id: crypto.randomUUID(), leadId: selectedLead.id, createdAt: now, kind: "Note", actor: signedInRep, detail: noteDraft.trim() };
    appendLeadWorkEntry(entry);
    setWorkEntries((current) => [entry, ...current]);
    const nextDueAt = time !== undefined ? new Date(time).toISOString() : followUpDraft || selectedLead.contactDueAt;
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
    const updated = { ...selectedLead, callAttempt: callDraft, lastCallAttemptAt: now, lastContactAt: callOutcome === "Spoke with client" ? now : selectedLead.lastContactAt, lastUpdatedAt: now, lastActivity: `Call ${callDraft} · ${callOutcome}` };
    setLeadRecords((current) => current.map((lead) => lead.id === selectedLead.id ? updated : lead));
    const entry: LeadWorkEntry = { id: crypto.randomUUID(), leadId: selectedLead.id, createdAt: now, kind: "Call", actor: signedInRep, callOutcome, detail: `Call ${callDraft} · ${callOutcome} (rep recorded)` };
    appendLeadWorkEntry(entry);
    setWorkEntries((current) => [entry, ...current]);
    setCallDraft(Math.min(callDraft + 1, 10));
    setWorkMessage(`Call ${callDraft} saved. ${selectedMissedReview?.status === "Reason needed" ? "Add a reason for the missed contact time below." : ""}`);
  };

  const blockedMeetingSlots = useMemo(() => new Map(leadRecords.flatMap((lead) => {
    if (!lead.bookDateTime) return [];
    if (isContactDateOnly(lead.bookDateTime)) return [];
    const [bookedDate, bookedTime] = toDateTimeInput(lead.bookDateTime).split("T");
    return bookedDate === bookingDate ? [[bookedTime, lead.clientName] as const] : [];
  })), [bookingDate, leadRecords]);

  const bookMeeting = () => {
    if (bookingClientPending || !bookingLeadId || !bookingDate || !bookingTime || blockedMeetingSlots.has(bookingTime)) return;
    const bookingInstant = sydneyContactTime(bookingDate + "T" + bookingTime);
    if (!Number.isFinite(bookingInstant)) return;
    const bookedAt = new Date(bookingInstant).toISOString();
    const bookedLead = leadRecords.find((lead) => lead.id === bookingLeadId);
    if (bookedLead?.leadStatus === "Qualified") saveQualifiedLead({ ...bookedLead, bookDateTime: bookedAt });
    setLeadRecords((current) => current.map((lead) => lead.id === bookingLeadId ? {
      ...lead,
      bookDateTime: bookedAt,
      lastActivity: "Meeting booked",
      lastUpdatedAt: new Date().toISOString(),
      nextAction: `Meeting · ${dateTimeFormatter.format(new Date(bookedAt))}`,
    } : lead));
    const entry: LeadWorkEntry = { id: crypto.randomUUID(), leadId: bookingLeadId, createdAt: new Date().toISOString(), kind: "Meeting", actor: signedInRep, detail: `Meeting booked for ${fullDateTime.format(new Date(bookedAt))}` };
    appendLeadWorkEntry(entry);
    setWorkEntries((current) => [entry, ...current]);
    setBookingTime("");
  };

  const showFrontRegister = !selectedLead && organizerView !== "book";

  return (
    <main className={base.appShell}>
      <aside className={base.sidebar}>
        <div className={base.logoWrap}>
          <Image src="/yello-energy-group-logo.jpg" alt="Yello Energy Group" width={529} height={139} priority />
        </div>
        <CrmSidebarNav active="rep-leads" activeClass={base.active} view="rep" previewRep={signedInRep} />
        <div className={base.userCard}>
          <b>{signedInRep.slice(0, 2).toUpperCase()}</b><div><strong>{signedInRep}</strong><span>Sales Representative</span></div>
        </div>
      </aside>

      <section className={base.workspace}>
        <div className={base.content}>
          <div className={base.breadcrumb}>Sales Matrix <b>›</b> {selectedLead ? selectedLead.clientName : "My Leads"}</div>

          <section data-crm-hero className={`crm-workspace-hero ${base.hero} ${styles.repHero}`}>
            <div>
              {selectedLead && <span className={base.kicker}>Prospect Source</span>}
              <h1>{selectedLead ? selectedLead.clientName : "Prospect Source"}</h1>
              {selectedLead && <p>{`${selectedLead.id} · ${prospectStatusLabel(selectedLead.leadStatus)} · ${leadLocation(selectedLead)}`}</p>}
            </div>
          </section>

          <section className={showFrontRegister ? styles.frontBoard : `${base.registerCard} ${styles.workCard}`}>
            <ClientRegisterBack token={registerReturn} className={styles.leadReturnActions}>
              {selectedLead && <button type="button" onClick={closeLead}>← {organizerView === "queue" ? "Back to Work Queue" : "Back to Lead Management"}</button>}
            </ClientRegisterBack>
            {selectedLead ? <LeadWorkView lead={selectedLead} entries={selectedEntries} missedReview={selectedMissedReview} missReasonDraft={missReasonDraft} callDraft={callDraft} callOutcome={callOutcome} noteDraft={noteDraft} nextActionDraft={nextActionDraft} followUpDraft={followUpDraft} followUpDateOnly={followUpDateOnly} message={workMessage} onMissReasonChange={setMissReasonDraft} onSaveMissReason={saveMissedReason} onCallChange={setCallDraft} onCallOutcomeChange={setCallOutcome} onSaveCall={saveCall} onNoteChange={setNoteDraft} onNextActionChange={setNextActionDraft} onFollowUpChange={setFollowUpDraft} onFollowUpModeChange={(dateOnly) => { setFollowUpDateOnly(dateOnly); setFollowUpDraft((value) => dateOnly ? value.slice(0, 10) : value); }} onSave={saveLeadWork} onStatusChange={(next) => requestLeadStatus(selectedLead, next)} onBook={() => openBooking(selectedLead)} /> : <>
            <header className={styles.registerHeading}>
              <h2>My Leads</h2>
              <div className={styles.headingActions}>
                <div className={styles.organizerTabs} role="tablist" aria-label="Lead organizer view">
                  <button type="button" role="tab" aria-selected={organizerView === "list"} className={styles.boardAction} onClick={() => changeOrganizerView("list")}>List View</button>
                  <button type="button" role="tab" aria-selected={organizerView === "queue"} className={styles.boardAction} onClick={() => changeOrganizerView("queue")}>Work Queue</button>
                </div>
                <Link href={repCalendarHref(signedInRep)} className={styles.boardAction}>Calendar</Link>
                <Link href={"/lead-creation?" + new URLSearchParams({ mode: "rep", rep: signedInRep })} className={`${styles.boardAction} ${styles.createOwnLead}`}>Create Own Lead</Link>
                {organizerView !== "book" && (missedNotifications.length > 0 || needsAttention || (organizerView === "queue" && repMissedReviews.length > 0)) &&
                  <button type="button" className={styles.attentionFilter}
                    aria-pressed={organizerView === "list" ? needsAttention : undefined}
                    aria-haspopup={organizerView === "queue" ? "dialog" : undefined}
                    onClick={() => {
                      if (organizerView === "queue") setOpenQueuePanel(missedPanel);
                      else applyLeadFilters(() => setNeedsAttention((current) => !current));
                    }}>
                    {organizerView === "list" && needsAttention ? "Clear missed contact filter"
                      : missedNotifications.length === 0 ? "Missed Contact History"
                      : missedNotifications.length + " missed contact " + (missedNotifications.length === 1 ? "notification" : "notifications")}
                  </button>}
              </div>
            </header>

            {organizerView === "list" && <>
            <div className={styles.filterDeck}>
              <div className={styles.statusOverview} aria-label="Lead status totals">
                {statusFilters.map((stage) => <button key={stage} type="button" aria-pressed={appliedStatus === stage} onClick={() => applyLeadFilters(() => setAppliedStatus((current) => current === stage ? "All" : stage))}>
                  <span>{stage === "All" ? "Total Leads" : prospectStatusLabel(stage)}</span><strong>{statusCounts[stage]}</strong>
                </button>)}
              </div>
              <div className={styles.typeOverview} aria-label="Client type totals">
                {clientTypes.map((type) => <button key={type} type="button" aria-pressed={clientType === type} onClick={() => applyLeadFilters(() => {
                  const next = clientType === type ? "" : type;
                  setClientType(next);
                  setDraftClientType(next);
                })}><span>{type}</span><strong>{clientTypeCounts[type]}</strong></button>)}
              </div>
            </div>

            <form className={styles.toolbar} onSubmit={(event) => { event.preventDefault(); applySearch(); }}>
              <label className={styles.searchField}><span>Search Leads</span><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Name, Lead ID, phone or location" /></label>
              <div className={styles.monthFilter}>
                <span id="prospect-months">Months</span>
                <details ref={monthPicker}><summary aria-labelledby="prospect-months prospect-month-selection"><span id="prospect-month-selection">{draftMonths.length === allMonths.length ? "All Months" : draftMonths.length === 1 ? registerMonths.find(({ value }) => value === draftMonths[0])?.label : draftMonths.length ? draftMonths.length + " months selected" : "Select months"}</span></summary>
                  <fieldset aria-label="Months">
                    <label><input type="checkbox" checked={draftMonths.length === allMonths.length} onChange={(event) => setDraftMonths(event.target.checked ? allMonths : [])} />All Months</label>
                    {registerMonths.map(({ value, label }) => <label key={value}><input type="checkbox" checked={draftMonths.includes(value)} onChange={(event) => {
                      const checked = event.target.checked;
                      setDraftMonths((current) => checked ? [...current, value] : current.filter((month) => month !== value));
                    }} />{label}</label>)}
                  </fieldset>
                </details>
              </div>
              <label><span>Year</span><select value={draftYear} onChange={(event) => setDraftYear(event.target.value)}><option value="">All Years</option>{registerYears(myLeads.map(lead => lead.leadCreationDate)).map((option) => <option key={option}>{option}</option>)}</select></label>
              <label><span>{CLIENT_TYPE_LABEL}</span><select value={draftClientType} onChange={(event) => setDraftClientType(event.target.value as LeadSiteType | "")}><option value="">All client types</option>{clientTypes.map((type) => <option key={type}>{type}</option>)}</select></label>
              <button type="submit" className={styles.searchButton} disabled={!draftMonths.length}>Submit</button>
              <button type="button" className={base.clearButton} onClick={clearFilters}>Clear</button>
            </form>


            </>}

            {organizerView === "book" ? <div className={styles.bookingView}>
              <header><h3>Book a Meeting</h3><button type="button" disabled={bookingClientPending || !bookingLeadId} onClick={() => { const lead = myLeads.find((item) => item.id === bookingLeadId); if (lead) openLead(lead); }}>← Back to Lead</button></header>
              <div className={styles.bookingControls}>
                <label><span>Client Name</span><select aria-label="Client Name" value={bookingLeadId} onChange={(event) => changeBooking({ leadId: event.target.value })}><option value="" disabled>Select a client</option>{myLeads.map((lead) => <option key={lead.id} value={lead.id}>{lead.clientName} · {lead.id}</option>)}</select></label>
                <label><span>Meeting Date</span><input type="date" aria-label="Meeting Date" value={bookingDate} min={new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date())} onChange={(event) => changeBooking({ date: event.target.value })} /></label>
              </div>
              <section className={styles.timeSlots} aria-label="Available meeting times">
                {meetingTimes.map((time) => { const bookedBy = blockedMeetingSlots.get(time); return <button key={time} type="button" disabled={bookingClientPending || !bookingLeadId || Boolean(bookedBy)} className={bookingTime === time ? styles.selectedTime : ""} onClick={() => setBookingTime(time)}><strong>{new Intl.DateTimeFormat("en-AU", { hour: "numeric", minute: "2-digit" }).format(new Date(`${bookingDate}T${time}:00`))}</strong><span>{bookedBy ? `Booked · ${bookedBy}` : "Available"}</span></button>; })}
              </section>
              <footer><span>{bookingTime && bookingLeadId ? `${myLeads.find((lead) => lead.id === bookingLeadId)?.clientName} · ${dateFormatter.format(new Date(`${bookingDate}T00:00:00`))} at ${bookingTime}` : bookingLeadId ? "Select an available time to continue." : "Select a client to continue."}</span><button type="button" disabled={bookingClientPending || !bookingLeadId || !bookingTime} onClick={bookMeeting}>Confirm Meeting</button></footer>
            </div> : organizerView === "queue" ? <div className={styles.queueDashboard} role="region" aria-label="Work Queue">
              <div className={styles.queueOverview}>
                <section className={styles.queueTotal} aria-label="Total Actions">
                  <h3>Total Actions</h3><strong>{pendingActionRows.length + completedActionRows.length}</strong>
                </section>
                <section className={styles.queueTotal} aria-label="Actions to Complete">
                  <h3>Actions to Complete</h3><strong>{pendingActionRows.length}</strong>
                </section>
              </div>

              <div className={styles.actionMetrics} role="group" aria-label="Action filters">
                {actionCategories.map((category) => <button key={category} type="button" aria-pressed={queueCategory === category}
                  onClick={() => setQueueCategory((current) => current === category ? null : category)}>
                  <span>{category}</span><strong>{pendingActionRows.filter(({ section }) => section === category).length}</strong>
                </button>)}
              </div>

              <div className={styles.queueGrid}>
                <section className={styles.queuePanel} aria-label={completedActionsPanel}>
                  <header><h3>{completedActionsPanel}<small>Today</small></h3><strong>{completedActionRows.length}</strong></header>
                  <div className={styles.queuePreview}><QueueLeadTable label={completedActionsPanel} entries={completedActionRows.slice(0, queuePreviewLimit)} onOpenLead={openLead} /></div>
                  {completedActionRows.length > queuePreviewLimit && <footer><button type="button" className={styles.boardAction} aria-haspopup="dialog" onClick={() => setOpenQueuePanel(completedActionsPanel)}>View all {completedActionRows.length} completed actions</button></footer>}
                </section>

                <section className={styles.queuePanel} aria-label={pendingActionsPanel}>
                  <header>
                    <h3>{pendingActionsPanel}{queueCategory && <small>{queueCategory}</small>}</h3>
                    {queueCategory && <button type="button" className={styles.boardAction} onClick={() => setQueueCategory(null)}>All Actions</button>}
                    <strong>{dueActionRows.length}</strong>
                  </header>
                  <div className={styles.queuePreview}><QueueLeadTable label={pendingActionsPanel} entries={dueActionRows.slice(0, queuePreviewLimit)} onOpenLead={openLead} /></div>
                  {dueActionRows.length > queuePreviewLimit && <footer><button type="button" className={styles.boardAction} aria-haspopup="dialog" onClick={() => setOpenQueuePanel(pendingActionsPanel)}>View all {dueActionRows.length} pending actions</button></footer>}
                </section>
              </div>
            </div> : <section className={styles.frontRegister} aria-label="Lead register">
              <CrmScrollArea className={`crm-register-grid ${styles.leadRegister}`} role="table" aria-label="My lead register">
              <div className={`crm-register-heading ${styles.leadRegisterHead}`} role="row">{["Client Name", "Lead ID", "Lead Status", "Lead Source", "Creation Log", "Last Update"].map((label) => <span role="columnheader" key={label}>{label}</span>)}</div>
              {filteredLeads.map((lead) => {
                const lastSavedAt = lead.lastUpdatedAt || lead.statusChangedAt || lead.leadCreationDate;
                const latestMiss = missedReviews.filter((item) => item.leadId === lead.id).sort((a, b) => Date.parse(b.detectedAt) - Date.parse(a.detectedAt))[0];
                const latestUpdate = getLeadLatestUpdate(lastSavedAt, latestMiss?.detectedAt);
                return <article key={lead.id} role="row" className={lead.bookDateTime ? styles.bookedLeadRow : ""}>
                <div role="cell" className={styles.leadClientCell}>
                  <button type="button" className="crm-record-name" onClick={() => openLead(lead)} title={lead.clientName}>{lead.clientName}</button>
                  <div className={styles.leadContactIcons}>
                    {lead.contact ? <a href={"tel:" + lead.contact} aria-label={"Call " + lead.clientName} title="Phone">☎</a> : <span title="Phone not recorded">☎</span>}
                    {lead.email ? <a href={"mailto:" + lead.email} aria-label={"Email " + lead.clientName} title="Email">✉</a> : <span title="Email not recorded">✉</span>}
                    {lead.location?.trim() ? <a href={"https://www.google.com/maps/search/?" + new URLSearchParams({ api: "1", query: lead.location.trim() })} target="_blank" rel="noreferrer" aria-label={"Location for " + lead.clientName} title={leadLocation(lead)}>⌖</a> : <span title="Location not recorded">⌖</span>}
                  </div>
                </div>
                <span role="cell">{lead.id}</span>
                <span role="cell"><span className={styles.leadStatusBadge}>{prospectStatusLabel(lead.leadStatus)}</span></span>
                <span role="cell"><span className={styles.leadSourceBadge} title={lead.leadSource}>{lead.leadSource}</span></span>
                <span role="cell"><time className={styles.leadDate}>{fullDateTime.format(new Date(lead.leadCreationDate))}</time></span>
                <div role="cell">{latestUpdate.missed ? <span className={`${styles.leadDate} ${styles.latestMissed}`}>Missed contact time</span> : <time className={styles.leadDate}>{fullDateTime.format(new Date(latestUpdate.at))}</time>}</div>
              </article>})}
              {!filteredLeads.length && <div className={base.emptyState}><strong>No leads match this search.</strong><span>Clear the filters and try again.</span></div>}
            </CrmScrollArea></section>}
            </>}
          </section>

          {openQueuePanel && <QueuePanelDialog title={openQueuePanel} entries={queuePanelRows} onClose={() => setOpenQueuePanel(null)} onOpenLead={openLead} />}

          {pendingStatus && pendingLead && <LeadStatusReview
            clientName={pendingLead.clientName}
            change={pendingStatus}
            onCancel={() => setPendingStatus(null)}
            onConfirm={() => {
              if (repStatus(pendingLead.leadStatus) === pendingStatus.from) moveLead(pendingLead.id, pendingStatus.to);
              setPendingStatus(null);
            }}
          />}
        </div>
      </section>
    </main>
  );
}

function QueueLeadTable({ label, entries, onOpenLead }: {
  label: string;
  entries: QueueTableRow[];
  onOpenLead: (lead: LeadSummary, missedReviewId?: string) => void;
}) {
  return <CrmScrollArea className={styles.queueScroll} aria-label={label + " leads"}>
    <table className="crm-front-register">
      <thead><tr><th scope="col">Client Name</th><th scope="col">{label === completedActionsPanel ? "Completed Action" : label === missedPanel ? "Review Status" : "Next Action"}</th></tr></thead>
      <tbody>
        {entries.map(({ id, lead, action, at, missedReviewId }) => <tr key={id ?? lead?.id}>
          <th scope="row">{lead ? <>
            <button type="button" className="crm-record-name" onClick={() => onOpenLead(lead, missedReviewId)} title={lead.clientName}>{lead.clientName}</button>
            <small>{prospectStatusLabel(lead.leadStatus)}</small>
          </> : "Client record unavailable"}</th>
          <td><span title={action}>{action}</span>{at && <time dateTime={at} title={fullDateTime.format(new Date(at))}>{fullDateTime.format(new Date(at))}</time>}</td>
        </tr>)}
        {entries.length === 0 && <tr><td colSpan={2}>{label === completedActionsPanel ? "No actions recorded today." : label === pendingActionsPanel ? "No pending actions in this group." : "No leads in this section."}</td></tr>}
      </tbody>
    </table>
  </CrmScrollArea>;
}

function QueuePanelDialog({ title, entries, onClose, onOpenLead }: {
  title: string;
  entries: QueueTableRow[];
  onClose: () => void;
  onOpenLead: (lead: LeadSummary, missedReviewId?: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);

  return <dialog ref={dialog} className={styles.queueDialog} aria-labelledby="queue-panel-title" onClose={onClose}>
    <header>
      <h2 id="queue-panel-title">{title}</h2>
      <button type="button" className={styles.boardAction} onClick={() => dialog.current?.close()}>Close</button>
    </header>
    {title === missedPanel && <p>Submitting a reason clears your pending notification. The reason and management review stay in this history.</p>}
    <QueueLeadTable label={title} entries={entries} onOpenLead={onOpenLead} />
  </dialog>;
}

function LeadStatusReview({ clientName, change, onCancel, onConfirm }: {
  clientName: string;
  change: PendingStatus;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [reviewed, setReviewed] = useState(false);
  useEffect(() => { dialog.current?.showModal(); }, []);

  return <dialog ref={dialog} className={styles.statusDialog} aria-labelledby="lead-status-review" onClose={onCancel}>
    <h2 id="lead-status-review">{reviewed ? "Confirm status change" : "Review status change"}</h2>
    <p>{clientName}</p>
    <dl><div><dt>Current Lead Status</dt><dd>{prospectStatusLabel(change.from)}</dd></div><div><dt>New Lead Status</dt><dd>{prospectStatusLabel(change.to)}</dd></div></dl>
    <div className={styles.statusDialogActions}>
      <button type="button" onClick={onCancel}>Cancel</button>
      {reviewed ? <button type="button" key="confirm" onClick={onConfirm}>Confirm status change</button>
        : <button type="button" key="review" onClick={() => setReviewed(true)}>Continue to confirmation</button>}
    </div>
  </dialog>;
}

function LeadWorkView({ lead, entries, missedReview, missReasonDraft, callDraft, callOutcome, noteDraft, nextActionDraft, followUpDraft, followUpDateOnly, message, onMissReasonChange, onSaveMissReason, onCallChange, onCallOutcomeChange, onSaveCall, onNoteChange, onNextActionChange, onFollowUpChange, onFollowUpModeChange, onSave, onStatusChange, onBook }: {
  lead: LeadSummary; entries: LeadWorkEntry[]; missedReview: MissedContactReview | null; missReasonDraft: string; callDraft: number; callOutcome: string; noteDraft: string; nextActionDraft: string; followUpDraft: string; followUpDateOnly: boolean; message: string;
  onMissReasonChange: (value: string) => void; onSaveMissReason: () => void; onCallChange: (value: number) => void; onCallOutcomeChange: (value: string) => void; onSaveCall: () => void;
  onNoteChange: (value: string) => void; onNextActionChange: (value: string) => void; onFollowUpChange: (value: string) => void; onFollowUpModeChange: (dateOnly: boolean) => void;
  onSave: () => void; onStatusChange: (value: LeadStatus) => void; onBook: () => void;
}) {
  return <div className={styles.leadWork}>

    <nav className={styles.leadWorkLinks} aria-label="Lead actions">
      {lead.contact && <><a href={`tel:${lead.contact}`} title="Call">☎ Call</a>
      <a href={`sms:${lead.contact}`} title="SMS">▣ SMS</a></>}
      {lead.email && <a href={`mailto:${lead.email}`} title="Email">✉ Email</a>}
      <Link href={`/client-profile?leadId=${encodeURIComponent(lead.id)}&from=rep-leads`}>◆ Client Profile</Link>
      <button type="button" onClick={onBook}>▦ Book in Calendar</button>
    </nav>
    <div className={styles.leadWorkGrid}>
      <section className={styles.leadWorkMain}>
        <header><h3>Lead Update</h3></header>
        <div className={styles.leadWorkFields}>
          <label><span>Lead Status</span><select value={repStatus(lead.leadStatus)} onChange={(event) => onStatusChange(event.target.value as LeadStatus)}>{leadStages.map((stage) => <option key={stage} value={stage}>{prospectStatusLabel(stage)}</option>)}</select></label>
          <label><span>Next Action</span><input value={nextActionDraft} onChange={(event) => onNextActionChange(event.target.value)} placeholder="What needs to happen next?" /></label>
          <div className={styles.followUpField}>
            <label><span>{followUpDateOnly ? "Follow-up Date" : "Follow-up Date & Time"}</span><input type={followUpDateOnly ? "date" : "datetime-local"} value={followUpDateOnly || followUpDraft.includes("T") ? followUpDraft : ""} onChange={(event) => onFollowUpChange(event.target.value)} /></label>
            <label><input type="checkbox" checked={followUpDateOnly} onChange={(event) => onFollowUpModeChange(event.target.checked)} />Date only · by 8:00 pm Sydney time</label>
          </div>
        </div>
        {repStatus(lead.leadStatus) === "Working On It" && <div className={styles.callWork}><div><span>CALL PROGRESS</span><strong>Lead Follow Up</strong></div><label>Call <select value={callDraft} onChange={(event) => onCallChange(Number(event.target.value))}>{Array.from({ length: 10 }, (_, index) => index + 1).map((attempt) => <option key={attempt} value={attempt} disabled={attempt !== (lead.callAttempt ?? 0) + 1}>Call {attempt}</option>)}</select></label><label>Outcome <select value={callOutcome} onChange={(event) => onCallOutcomeChange(event.target.value)}><option>No answer</option><option>Left message</option><option>Spoke with client</option></select></label><button type="button" disabled={(lead.callAttempt ?? 0) >= 10} onClick={onSaveCall}>Save Call</button></div>}
        <label className={styles.leadNoteField}><span>Conversation Notes / Summary</span><textarea value={noteDraft} onChange={(event) => onNoteChange(event.target.value)} placeholder="What did the client say? Record their needs, questions and your next commitment." /></label>
        <div className={styles.leadSaveRow}><p role="status">{message || "A saved note becomes part of this lead’s history."}</p><button type="button" onClick={onSave}>Save Lead Update</button></div>
        {repStatus(lead.leadStatus) === "Qualified" && <div className={styles.qualifiedNotice}><strong>Qualified prospect</strong><span>This client is ready for Deal Source.</span><Link href={"/deals?" + new URLSearchParams({ rep: lead.leadOwner })}>Open Deal Source →</Link></div>}
        {missedReview && <section className={styles.missedReasonInline} aria-label="Missed contact reason">
          <strong>Missed contact time</strong>
          <time dateTime={missedReview.dueAt}>{fullDateTime.format(new Date(missedReview.dueAt))}</time>
          {missedReview.lateContactAt && <span>Client reached {lateContactDelay(missedReview.dueAt, missedReview.lateContactAt)} · {fullDateTime.format(new Date(missedReview.lateContactAt))}</span>}
          {missedReview.lateAttemptAt && !missedReview.lateContactAt && <span>Call attempted {lateContactDelay(missedReview.dueAt, missedReview.lateAttemptAt)} · {fullDateTime.format(new Date(missedReview.lateAttemptAt))}</span>}
          <textarea value={missReasonDraft} onChange={(event) => onMissReasonChange(event.target.value)} placeholder="Why was this contact time missed?" aria-label="Reason for missed contact" />
          <button type="button" onClick={onSaveMissReason}>Send Reason for Review</button>
        </section>}
        <section className={styles.leadHistory}><header><span>LEAD HISTORY</span><h3>Latest updates first</h3></header>{entries.length ? entries.map((entry) => <article key={entry.id} className={entry.kind === "Missed Deadline" ? styles.missedHistoryEntry : ""}><time>{fullDateTime.format(new Date(entry.createdAt))}</time><strong>{entry.kind === "Missed Deadline" ? "Missed contact time" : entry.kind}</strong><div><p>{entry.detail}</p></div></article>) : <p className={styles.emptyHistory}>No updates saved yet. The original lead summary is shown alongside.</p>}</section>
      </section>
      <aside className={styles.leadWorkAside}><span>CLIENT SNAPSHOT</span><dl><div><dt>Phone</dt><dd>{lead.contact || "Not recorded"}</dd></div><div><dt>Email</dt><dd>{lead.email || "Not recorded"}</dd></div><div><dt>Location</dt><dd>{leadLocation(lead)}</dd></div><div><dt>{CLIENT_TYPE_LABEL}</dt><dd>{lead.siteType}</dd></div><div><dt>Lead Source</dt><dd>{lead.leadSource}</dd></div><div><dt>Next Action</dt><dd>{lead.nextAction || "Not set"}</dd></div><div><dt>Meeting</dt><dd>{lead.bookDateTime ? fullDateTime.format(new Date(lead.bookDateTime)) : "Not booked"}</dd></div></dl><div><span>LATEST LEAD SUMMARY</span><p>{lead.leadNotes || "No summary recorded."}</p></div></aside>
    </div>
  </div>;
}
