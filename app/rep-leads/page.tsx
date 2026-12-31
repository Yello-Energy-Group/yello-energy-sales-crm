"use client";

import { crmDateFormatter } from "@/lib/crm-date.mjs";
import { dealIdForLead } from "@/lib/deal-outcome";
import { ClientRegisterBack } from "@/components/client-register-back";

import { CrmScrollArea } from "@/components/crm-scroll-area";
import { registerMonths, registerYears, sydneyRecordDate } from "@/lib/register-period";
import { prospectRegisterStatus } from "@/lib/client-register";
import { buildLeadWorkQueue, workQueueSections, type WorkQueueEntry } from "@/lib/leads/lead-management";
import { CLIENT_TYPE_LABEL, LEAD_TYPE_LABEL, clientTypes, getLeadSourceType, resolveLeadPrerequisites } from "@/lib/leads/lead-management";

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
import { appendLeadWorkEntry, attributedLeadWorkEntries, type AttributedLeadWorkEntry, LeadWorkEntry, leadContactMethods, type LeadContactMethod, loadCreatedRepLeads, loadLeadWorkEntries, loadMissedContactReviews, loadRepWorkspace, MissedContactReview, recordedLeadCalls, storedDealNumber, saveMissedContactReviews, saveQualifiedLead, saveRepWorkspace, uniqueLeadWorkEntries } from "@/lib/leads/rep-workspace-storage";
import { LeadDetailsGroup, LeadDetailsPopup, LeadPrerequisitesEditor, leadDetailsChanges, useSavedClientDetails, type LeadPrerequisites } from "./lead-details";
import { reserveRepNumber, stageCode } from "@/lib/leads/rep-numbering";
import { seedJackLocalLeads } from "@/lib/leads/jack-local-leads";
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
const dateFormatter = crmDateFormatter({
  day: "2-digit",
  month: "short",
  year: "numeric",
});

const dateTimeFormatter = crmDateFormatter({
  day: "2-digit",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
});

type OrganizerView = "list" | "queue" | "book";
type LeadFilterStatus = typeof statusFilters[number];
const fullDate = crmDateFormatter({ day: "numeric", month: "short", year: "numeric", timeZone: "Australia/Sydney" });
const fullDateTime = crmDateFormatter({ day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Australia/Sydney" });
const shortWorkDate = crmDateFormatter({ day: "numeric", month: "short", year: "2-digit", timeZone: "Australia/Sydney" });
const shortWorkDateTime = crmDateFormatter({ day: "numeric", month: "short", year: "2-digit", hour: "numeric", minute: "2-digit", timeZone: "Australia/Sydney" });
function formatWorkTime(value?: string) {
  if (!value) return "—";
  const dateOnly = isContactDateOnly(value);
  const date = new Date(dateOnly ? value + "T12:00:00Z" : value);
  return Number.isNaN(date.getTime()) ? "—" : (dateOnly ? shortWorkDate : shortWorkDateTime).format(date);
}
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

function repCalendarHref(rep: string, fromLeads = "list") {
  return "/rep-dashboard?" + new URLSearchParams({ rep, workspace: "calendar", fromLeads });
}

function leadLocation(lead: LeadSummary) { return lead.location?.trim() || "Location not recorded"; }
const meetingTimes = ["08:00", "08:30", "09:00", "09:30", "10:00", "10:30", "11:00", "11:30", "12:00", "12:30", "13:00", "13:30", "14:00", "14:30", "15:00", "15:30", "16:00", "16:30", "17:00", "17:30", "18:00", "18:30", "19:00"];

export default function RepLeadViewPage() {
  const { open: admitSelection, cancel: cancelSelection } = useReviewAdmission();
  const [signedInRep, setSignedInRep] = useState(defaultPreviewRep);
  const [query, setQuery] = useState("");
  const [clientType, setClientType] = useState<LeadSiteType | "">("");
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
  const [returnToWork, setReturnToWork] = useState(false);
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
  const [clockTick, setClockTick] = useState(0);
  const [leadRecords, setLeadRecords] = useState<LeadSummary[]>([]);
  const [originalLeads, setOriginalLeads] = useState(() => new Map<string, LeadSummary>());
  const [bookingLeadId, setBookingLeadId] = useState("");
  const [bookingFromQueue, setBookingFromQueue] = useState(false);
  const [bookingClientPending, setBookingClientPending] = useState(false);
  const [bookingDate, setBookingDate] = useState(() => new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()));
  const [bookingTime, setBookingTime] = useState("");
  const pendingBooking = useRef<{ leadId: string; date: string } | null>(null);
  const [workspaceLoaded, setWorkspaceLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function loadWorkspace() {
      const locationParams = new URLSearchParams(window.location.search);
      const requestedView = locationParams.get("view");
      setRegisterReturn(locationParams.get("registerReturn"));
      setReturnToWork(locationParams.get("tab") === "work");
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
      if (process.env.NODE_ENV === "development" && !hostedReview && rep === "Jack" && ["127.0.0.1", "localhost"].includes(window.location.hostname)) await seedJackLocalLeads();
      if (cancelled) return;
      const unique = new Map(loadCreatedRepLeads().map((lead) => [lead.id, lead]));
      const records = [...unique.values()].map((lead) => {
        const saved = stored[lead.id];
        return applyLeadReactivation(saved ? { ...lead, ...saved, leadStatus: repStatus(saved.leadStatus) } : lead, events);
      });
      setSignedInRep(rep);
      setOriginalLeads(unique);
      setLeadRecords(visibleLeadsForViewer(records, { role: "rep", repName: rep }));
      const assignmentEntries: LeadWorkEntry[] = events.filter((event) => event.record.kind === "Lead").map((event) => ({
        id: `reactivation:${event.resultId}:${event.at}`, leadId: event.resultId, createdAt: event.at, kind: "Status", actor: "Management",
        detail: `${event.action === "Reopen" ? "Reopened" : "Reassigned"} · ${event.record.stage} · ${event.record.owner} → ${event.assignedTo} · ${event.note}`,
      }));
      setWorkEntries([...assignmentEntries, ...loadLeadWorkEntries()]);
      setMissedReviews(loadMissedContactReviews());
      setWorkspaceLoaded(true);
    }
    void loadWorkspace().catch(() => setWorkMessage("Could not load the lead workspace. Refresh to retry."));
    return () => { cancelled = true; };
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
  }, [selectedLeadId, workspaceLoaded]);

  const myLeads = useMemo(
    () => leadRecords,
    [leadRecords],
  );
  const selectedLead = myLeads.find((lead) => lead.id === selectedLeadId) ?? null;
  const selectedEntries = attributedLeadWorkEntries(uniqueLeadWorkEntries(workEntries.filter((entry) => entry.leadId === selectedLeadId).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))));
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
        lead.leadNumber ?? lead.id,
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
    const actionNames: Partial<Record<LeadWorkEntry["kind"], string>> = { Call: "Call recorded", Meeting: "Meeting booked", Note: "Lead note saved", "Follow-up": "Follow-up updated", Status: "Lead status changed" };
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
  const statusCounts = Object.fromEntries(statusFilters.map((stage) => [stage, stage === "All" ? matchingLeads.length : leadsOfSelectedType.filter((lead) => repStatus(lead.leadStatus) === stage).length]));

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
      setMonths(draftMonths);
      setYear(draftYear);
    });
  };

  const clearFilters = () => {
    if (monthPicker.current) monthPicker.current.open = false;
    setQuery("");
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

  const moveLead = async (leadId: string, nextStatus: LeadStatus) => {
    const lead = leadRecords.find((row) => row.id === leadId);
    if (!lead || repStatus(lead.leadStatus) === nextStatus) return;
    const prerequisites = resolveLeadPrerequisites(lead);
    if (nextStatus === "Qualified" && !prerequisites) {
      setWorkMessage("Save System Type, Lead Type and Client Type in Lead Details before qualifying.");
      return;
    }
    const now = new Date().toISOString();
    let dealNumber = lead.dealNumber ?? storedDealNumber(leadId);
    if (nextStatus === "Qualified" && !dealNumber) {
      try { dealNumber = await reserveRepNumber("D", lead.id, signedInRep, now); }
      catch { setWorkMessage("Could not issue the deal number. Please retry."); return; }
    }
    const updated = { ...lead, dealNumber, ...(nextStatus === "Qualified" ? prerequisites : {}), leadStatus: nextStatus, statusChangedAt: now, lastUpdatedAt: now, lastActivity: `Status changed to ${prospectStatusLabel(nextStatus)}` };
    const code = stageCode(nextStatus);
    let reference = "";
    if (code) {
      try { reference = await reserveRepNumber(code, lead.id, signedInRep, now); }
      catch { setWorkMessage("Could not issue the stage reference. Please retry."); return; }
    }
    saveRepWorkspace([updated]);
    setLeadRecords((current) => current.map((row) => row.id === leadId ? updated : row));
    const entry: AttributedLeadWorkEntry = { id: crypto.randomUUID(), leadId, createdAt: now, kind: "Status", actor: signedInRep, detail: `${prospectStatusLabel(lead.leadStatus)} → ${prospectStatusLabel(nextStatus)} · ${signedInRep}` };
    if (reference) entry.detail += " · " + reference;
    appendLeadWorkEntry(entry);
    setWorkEntries((current) => [entry, ...current]);
    saveQualifiedLead(updated);
  };

  const requestLeadStatus = (lead: LeadSummary, to: LeadStatus) => {
    const from = repStatus(lead.leadStatus);
    if (from === to) return;
    if (to === "Qualified" && !resolveLeadPrerequisites(lead)) {
      setWorkMessage("Save System Type, Lead Type and Client Type in Lead Details before qualifying.");
      return;
    }
    if (reviewedStatuses.has(from) || reviewedStatuses.has(to)) {
      setPendingStatus({ leadId: lead.id, from, to });
    } else {
      moveLead(lead.id, to);
    }
  };

  function saveLeadDetails(lead: LeadSummary, values: LeadPrerequisites) {
    const latest = leadRecords.find(row => row.id === lead.id);
    if (!latest) return;
    const prerequisites = resolveLeadPrerequisites({ ...values, leadSource: latest.leadSource });
    if (!prerequisites) return;
    const changes = leadDetailsChanges(latest, prerequisites);
    if (!changes.length) return;
    const now = new Date().toISOString();
    const updated = { ...latest, ...prerequisites, lastUpdatedAt: now, lastActivity: "Lead Details updated" };
    const entry: AttributedLeadWorkEntry = {
      id: crypto.randomUUID(), leadId: lead.id, createdAt: now, kind: "Lead Details", actor: signedInRep,
      detail: "Lead Details updated · " + changes.map(({ label, before, after }) => `${label} ${before} → ${after}`).join(" · "),
    };
    appendLeadWorkEntry(entry);
    setWorkEntries(current => [entry, ...current]);
    setLeadRecords(current => current.map(row => row.id === lead.id ? updated : row));
    if (updated.leadStatus === "Qualified") saveQualifiedLead(updated);
    setWorkMessage("Lead Details saved.");
  }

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
    setReturnToWork(false);
    if (hostedReview) return navigateHosted(params.toString());
    setOrganizerView(fromQueue ? "queue" : "list");
    setSelectedLeadId(lead.id);
    setNoteDraft("");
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

  const saveLeadNote = (contactMethod: LeadContactMethod) => {
    if (!selectedLead || !noteDraft.trim() || !leadContactMethods.includes(contactMethod)) return false;
    const now = new Date().toISOString();
    const entry: AttributedLeadWorkEntry = {
      id: crypto.randomUUID(), leadId: selectedLead.id, createdAt: now,
      kind: "Note", actor: signedInRep, contactMethod, detail: noteDraft.trim(),
    };
    if (!appendLeadWorkEntry(entry)) return false;
    setWorkEntries(current => [entry, ...current]);
    const updatedLead = { ...selectedLead, leadNotes: entry.detail, lastActivity: contactMethod + " note saved", lastUpdatedAt: now };
    setLeadRecords(current => current.map(lead => lead.id === updatedLead.id ? updatedLead : lead));
    if (updatedLead.leadStatus === "Qualified") saveQualifiedLead(updatedLead);
    setNoteDraft("");
    setWorkMessage("Lead note saved.");
    return true;
  };

  const saveFollowUp = () => {
    if (!selectedLead) return false;
    const time = followUpDraft ? sydneyContactTime(followUpDraft) : undefined;
    if (time !== undefined && !Number.isFinite(time)) {
      setWorkMessage("Enter a valid Sydney follow-up time.");
      return false;
    }
    const now = new Date().toISOString();
    const nextAction = nextActionDraft.trim() || selectedLead.nextAction || "";
    const existingDueAt = selectedLead.contactDueAt ?? "";
    const existingDateOnly = isContactDateOnly(existingDueAt);
    const contactDueAt = time === undefined ? (existingDateOnly ? existingDueAt : "") : new Date(time).toISOString();
    const actionChanged = nextAction !== (selectedLead.nextAction ?? "");
    const dateChanged = existingDateOnly
      ? existingDueAt !== contactDueAt
      : (existingDueAt ? toDateTimeInput(existingDueAt) : "") !== followUpDraft;
    if (!actionChanged && !dateChanged) { setWorkMessage("No changes to save."); return true; }
    const changes = [];
    if (actionChanged) changes.push(`Next Action · ${selectedLead.nextAction || "—"} → ${nextAction || "—"}`);
    if (dateChanged) changes.push(`Follow-up Date & Time · ${formatWorkTime(existingDueAt)} → ${formatWorkTime(contactDueAt)}`);
    else if (existingDueAt) changes.push(`Follow-up Date & Time · ${formatWorkTime(existingDueAt)}`);
    const entry: AttributedLeadWorkEntry = {
      id: crypto.randomUUID(), leadId: selectedLead.id, createdAt: now,
      kind: "Follow-up", actor: signedInRep, detail: changes.join("\n"),
    };
    if (!appendLeadWorkEntry(entry)) return false;
    setWorkEntries(current => [entry, ...current]);
    const updatedLead = {
      ...selectedLead, nextAction, contactDueAt: dateChanged ? contactDueAt : selectedLead.contactDueAt,
      contactScheduleSetAt: dateChanged ? now : selectedLead.contactScheduleSetAt,
      lastActivity: "Follow-up updated", lastUpdatedAt: now,
    };
    setLeadRecords(current => current.map(lead => lead.id === updatedLead.id ? updatedLead : lead));
    if (updatedLead.leadStatus === "Qualified") saveQualifiedLead(updatedLead);
    setWorkMessage("Follow-up saved.");
    return true;
  };

  const saveMissedReason = () => {
    if (!selectedMissedReview || !missReasonDraft.trim()) return false;
    const reviews = loadMissedContactReviews();
    const target = reviews.find(item => item.id === selectedMissedReview.id && item.leadOwner === signedInRep && item.status === "Reason needed");
    if (!target) { setMissedReviews(reviews); return false; }
    const updated = reviews.map(item => item.id === target.id ? {
      ...item, reason: missReasonDraft.trim(), submittedAt: new Date().toISOString(), status: "Pending management review" as const,
    } : item);
    saveMissedContactReviews(updated);
    setMissedReviews(updated);
    const entry: AttributedLeadWorkEntry = { id: crypto.randomUUID(), leadId: selectedMissedReview.leadId, createdAt: new Date().toISOString(), kind: "Missed Deadline", actor: signedInRep, detail: `Rep reason submitted for management review: ${missReasonDraft.trim()}` };
    appendLeadWorkEntry(entry);
    setWorkEntries((current) => [entry, ...current]);
    setMissReasonDraft("");
    setWorkMessage("Reason sent for management review.");
    return true;
  };

  const saveCall = () => {
    if (!selectedLead || repStatus(selectedLead.leadStatus) !== "Working On It" || callDraft !== (selectedLead.callAttempt ?? 0) + 1 || callDraft > 10) return false;
    const now = new Date().toISOString();
    const updated = { ...selectedLead, callAttempt: callDraft, lastCallAttemptAt: now, lastContactAt: callOutcome === "Spoke with client" ? now : selectedLead.lastContactAt, lastUpdatedAt: now, lastActivity: `Call ${callDraft} · ${callOutcome}` };
    setLeadRecords((current) => current.map((lead) => lead.id === selectedLead.id ? updated : lead));
    const entry: AttributedLeadWorkEntry = { id: crypto.randomUUID(), leadId: selectedLead.id, createdAt: now, kind: "Call", actor: signedInRep, callOutcome, detail: `Call ${callDraft} · ${callOutcome} (rep recorded)` };
    appendLeadWorkEntry(entry);
    setWorkEntries((current) => [entry, ...current]);
    setCallDraft(Math.min(callDraft + 1, 10));
    setWorkMessage(`Call ${callDraft} saved. ${selectedMissedReview?.status === "Reason needed" ? "Add a reason for the missed contact time below." : ""}`);
    return true;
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
    if (!bookedLead) return;
    const now = new Date().toISOString();
    const nextAction = `Meeting · ${dateTimeFormatter.format(new Date(bookedAt))}`;
    const updated = { ...bookedLead, bookDateTime: bookedAt, lastActivity: "Meeting booked", lastUpdatedAt: now, nextAction };
    const entry: AttributedLeadWorkEntry = {
      id: crypto.randomUUID(), leadId: bookingLeadId, createdAt: now, kind: "Meeting", actor: signedInRep,
      detail: `Meeting booked for ${fullDateTime.format(new Date(bookedAt))}\nNext Action · ${bookedLead.nextAction || "—"} → ${nextAction}`,
    };
    if (!appendLeadWorkEntry(entry)) return;
    if (updated.leadStatus === "Qualified") saveQualifiedLead(updated);
    setLeadRecords(current => current.map(lead => lead.id === bookingLeadId ? updated : lead));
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
              {selectedLead && <span className={base.kicker}>Lead Management</span>}
              <h1>{selectedLead ? selectedLead.clientName : "Lead Management"}</h1>
              {selectedLead && <p>{`${selectedLead.leadNumber ?? selectedLead.id} · ${prospectStatusLabel(selectedLead.leadStatus)} · ${leadLocation(selectedLead)}`}</p>}
            </div>
          </section>

          <section className={showFrontRegister ? styles.frontBoard : `${base.registerCard} ${styles.workCard}`}>
            <ClientRegisterBack token={registerReturn} className={styles.leadReturnActions}>
              {selectedLead && <button type="button" onClick={closeLead}>← {organizerView === "queue" ? "Back to Work Queue" : "Back to Lead Management"}</button>}
            </ClientRegisterBack>
            {selectedLead ? <LeadWorkView key={selectedLead.id} startInWork={returnToWork || organizerView === "queue" || Boolean(selectedMissedId)} returnToQueue={organizerView === "queue"} lead={selectedLead} originalLead={originalLeads.get(selectedLead.id)} onSaveLeadDetails={values => saveLeadDetails(selectedLead, values)} entries={selectedEntries} missedReview={selectedMissedReview} missReasonDraft={missReasonDraft} callDraft={callDraft} callOutcome={callOutcome} noteDraft={noteDraft} nextActionDraft={nextActionDraft} followUpDraft={followUpDraft} message={workMessage} onMissReasonChange={setMissReasonDraft} onSaveMissReason={saveMissedReason} onCallChange={setCallDraft} onCallOutcomeChange={setCallOutcome} onSaveCall={saveCall} onNoteChange={setNoteDraft} onNextActionChange={setNextActionDraft} onFollowUpChange={setFollowUpDraft} onSaveNote={saveLeadNote} onSaveFollowUp={saveFollowUp} onStatusChange={(next) => requestLeadStatus(selectedLead, next)} onBook={() => openBooking(selectedLead)} /> : <>
            <header className={styles.registerHeading}>
              <h2>My Leads</h2>
              <div className={styles.headingActions}>
                <div className={styles.organizerTabs} role="tablist" aria-label="Lead organizer view">
                  <button type="button" role="tab" aria-selected={organizerView === "list"} className={styles.boardAction} onClick={() => changeOrganizerView("list")}>List View</button>
                  <button type="button" role="tab" aria-selected={organizerView === "queue"} className={styles.boardAction} onClick={() => changeOrganizerView("queue")}>Work Queue</button>
                </div>
                <Link href={repCalendarHref(signedInRep, organizerView === "queue" ? "queue" : "list")} className={styles.boardAction}>Calendar</Link>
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
                {statusFilters.map((stage) => <button key={stage} type="button" aria-pressed={appliedStatus === stage && (stage !== "All" || !clientType)} onClick={() => applyLeadFilters(() => {
                  if (stage === "All") setClientType("");
                  setAppliedStatus((current) => current === stage ? "All" : stage);
                })}>
                  <span>{stage === "All" ? "Total Leads" : prospectStatusLabel(stage)}</span><strong>{statusCounts[stage]}</strong>
                </button>)}
              </div>
              <div className={styles.typeOverview} aria-label="Client type totals">
                {clientTypes.map((type) => <button key={type} type="button" aria-pressed={clientType === type} onClick={() => applyLeadFilters(() => {
                  const next = clientType === type ? "" : type;
                  setClientType(next);
                })}><span>{type}</span><strong>{clientTypeCounts[type]}</strong></button>)}
              </div>
            </div>

            <form className={styles.toolbar} onSubmit={(event) => { event.preventDefault(); applySearch(); }}>
              <label className={styles.searchField}><span>Search Leads</span><input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Name, Lead ID, phone or location" /></label>
              <div className={styles.monthFilter}>
                <span id="prospect-months">Months</span>
                <details ref={monthPicker} data-close-on-outside="true"><summary aria-labelledby="prospect-months prospect-month-selection"><span id="prospect-month-selection">{draftMonths.length === allMonths.length ? "All Months" : draftMonths.length === 1 ? registerMonths.find(({ value }) => value === draftMonths[0])?.label : draftMonths.length ? draftMonths.length + " months selected" : "Select months"}</span></summary>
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
              <div className={`crm-register-heading ${styles.leadRegisterHead}`} role="row">{["Client Name", "Lead ID", "Lead Status", "Lead Source", LEAD_TYPE_LABEL, "Creation Log", "Last Update"].map((label) => <span role="columnheader" key={label}>{label}</span>)}</div>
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
                <span role="cell"><span className={styles.leadIdBadge} title={lead.leadNumber ?? lead.id}>{lead.leadNumber ?? lead.id}</span></span>
                <span role="cell"><span className={styles.leadStatusBadge}>{prospectStatusLabel(lead.leadStatus)}</span></span>
                <span role="cell"><span className={styles.leadSourceBadge} title={lead.leadSource}>{lead.leadSource}</span></span>
                <span role="cell"><span className={styles.leadSourceBadge}>{getLeadSourceType(lead.leadSource, lead.leadRelationship) ?? "Not recorded"}</span></span>
                <span role="cell"><time className={styles.leadDate} title={fullDateTime.format(new Date(lead.leadCreationDate))}>{fullDateTime.format(new Date(lead.leadCreationDate))}</time></span>
                <div role="cell">{latestUpdate.missed ? <span className={`${styles.leadDate} ${styles.latestMissed}`}>Missed contact time</span> : <time className={styles.leadDate} title={fullDateTime.format(new Date(latestUpdate.at))}>{fullDateTime.format(new Date(latestUpdate.at))}</time>}</div>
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

function ClientContactActions({ phone, email, address }: { phone?: string; email?: string; address?: string }) {
  const options = [
    { label: "Call", icon: "☎", value: phone, href: "tel:" + phone, action: "Call number" },
    { label: "SMS", icon: "▣", value: phone, href: "sms:" + phone, action: "Write SMS" },
    { label: "Email", icon: "✉", value: email, href: "mailto:" + email, action: "Write email" },
    { label: "Location", icon: "⌖", value: address, href: "https://www.google.com/maps/search/?" + new URLSearchParams({ api: "1", query: address ?? "" }), action: "Open map" },
  ];
  const [selected, setSelected] = useState("");
  const [feedback, setFeedback] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const detail = options.find(option => option.label === selected);
  useEffect(() => { if (selected) dialog.current?.showModal(); }, [selected]);

  async function copyDetail() {
    if (!detail?.value) return;
    try {
      await navigator.clipboard.writeText(detail.value);
      setFeedback("Copied");
    } catch {
      field.current?.focus();
      field.current?.select();
      setFeedback("Text selected. Use your device’s Copy command.");
    }
  }

  return <>
    {options.map(option => <button key={option.label} type="button" className={styles.boardAction} aria-haspopup="dialog"
      onClick={() => { setFeedback(""); setSelected(option.label); }}><span aria-hidden="true">{option.icon}</span> {option.label}</button>)}
    {detail && <dialog ref={dialog} className={styles.intakeDialog} aria-labelledby="contact-detail-heading" onClose={() => setSelected("")}>
      <header><h2 id="contact-detail-heading">{detail.label}</h2><button type="button" className={styles.boardAction} onClick={() => dialog.current?.close()}>Close</button></header>
      <div className={styles.leadActionBody}>
        {detail.value ? <div className={styles.leadActionFields}>
          <label className={styles.leadActionWide}><span>{selected === "Location" ? "Client address" : selected === "Email" ? "Email address" : "Phone number"}</span>
            <input ref={field} value={detail.value} readOnly onFocus={event => event.target.select()} /></label>
          <footer><button type="button" className={styles.boardAction} onClick={copyDetail}>Copy</button>
            <a className={styles.boardAction} href={detail.href} target={selected === "Location" ? "_blank" : undefined} rel={selected === "Location" ? "noreferrer" : undefined}>{detail.action}</a></footer>
          <span role="status">{feedback}</span>
        </div> : <p>No {selected === "Location" ? "address" : selected === "Email" ? "email address" : "phone number"} recorded for this client.</p>}
      </div>
    </dialog>}
  </>;
}

function LeadWorkView({ lead, startInWork, returnToQueue, originalLead, onSaveLeadDetails, entries, missedReview, missReasonDraft, callDraft, callOutcome, noteDraft, nextActionDraft, followUpDraft, message, onMissReasonChange, onSaveMissReason, onCallChange, onCallOutcomeChange, onSaveCall, onNoteChange, onNextActionChange, onFollowUpChange, onSaveNote, onSaveFollowUp, onStatusChange, onBook }: {
  lead: LeadSummary; startInWork: boolean; returnToQueue: boolean; originalLead?: LeadSummary; onSaveLeadDetails: (values: LeadPrerequisites) => void; entries: AttributedLeadWorkEntry[]; missedReview: MissedContactReview | null; missReasonDraft: string; callDraft: number; callOutcome: string; noteDraft: string; nextActionDraft: string; followUpDraft: string; message: string;
  onMissReasonChange: (value: string) => void; onSaveMissReason: () => boolean; onCallChange: (value: number) => void; onCallOutcomeChange: (value: string) => void; onSaveCall: () => boolean;
  onNoteChange: (value: string) => void; onNextActionChange: (value: string) => void; onFollowUpChange: (value: string) => void;
  onSaveNote: (method: LeadContactMethod) => boolean; onSaveFollowUp: () => boolean; onStatusChange: (value: LeadStatus) => void; onBook: () => void;
}) {
  const [tab, setTab] = useState<"snapshot" | "work">(startInWork ? "work" : "snapshot");
  const [action, setAction] = useState<"status" | "call" | "requirements" | "followUp" | "missed" | null>(null);
  const [reviewNote, setReviewNote] = useState(false);
  const [reviewMissedReason, setReviewMissedReason] = useState(false);
  const shownMissedReview = useRef<string>(null);
  const [contactMethod, setContactMethod] = useState<LeadContactMethod | "">("");
  const actionDialog = useRef<HTMLDialogElement>(null);
  const status = repStatus(lead.leadStatus);
  const actionTitles = { status: "Change Lead Status", call: "Record Call", requirements: "Edit Lead", followUp: "Set Follow-up", missed: "Missed contact time" };
  useEffect(() => { if (action) actionDialog.current?.showModal(); }, [action]);
  useEffect(() => {
    if (tab !== "work" || !missedReview || action || shownMissedReview.current === missedReview.id) return;
    shownMissedReview.current = missedReview.id;
    setAction("missed");
  }, [action, missedReview, tab]);
  const resetNote = () => {
    setReviewNote(false);
    setContactMethod("");
    onNoteChange("");
  };
  const profile = useSavedClientDetails(lead.id);
  const clientName = profile?.preferredName || lead.clientName;
  const phone = profile?.phone || lead.contact;
  const email = profile?.email || lead.email;
  const location = profile?.address
    ? [profile.address, profile.suburb, profile.postcode].filter(Boolean).join(", ")
    : leadLocation(lead);
  const profileParams = new URLSearchParams({ leadId: lead.id, rep: lead.leadOwner, from: "rep-leads" });
  if (returnToQueue) profileParams.set("returnView", "queue");
  const notes = entries.filter(entry => entry.kind === "Note" && entry.actor !== "System" && !entry.detail.startsWith("Lead Details updated · "));
  const nextActionHistory = entries.filter(entry =>
    entry.kind === "Follow-up" || (entry.kind === "Meeting" && entry.detail.startsWith("Meeting booked for ")),
  );
  const tabs = [{ key: "snapshot", label: "Client Snapshot" }, { key: "work", label: "Work Lead" }] as const;

  return <div className={styles.leadWork}>
    <div className={styles.leadRecordTabs} role="tablist" aria-label="Prospect record" onKeyDown={event => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const next = event.key === "Home" ? "snapshot" : event.key === "End" ? "work" : tab === "snapshot" ? "work" : "snapshot";
      setTab(next);
      event.currentTarget.querySelector<HTMLButtonElement>("#prospect-tab-" + next)?.focus();
    }}>
      {tabs.map(({ key, label }) => <button id={"prospect-tab-" + key} key={key} type="button" role="tab"
        aria-selected={tab === key} aria-controls={"prospect-panel-" + key}
        tabIndex={tab === key ? 0 : -1} onClick={() => setTab(key)}>{label}</button>)}
    </div>
    <section id="prospect-panel-snapshot" role="tabpanel" aria-labelledby="prospect-tab-snapshot" hidden={tab !== "snapshot"}>
      <div className={styles.prospectSnapshot}>
        <header className={styles.prospectSnapshotHeader}>
          <div><h3>{clientName}</h3><span>{lead.leadNumber ?? lead.id}</span></div>
          <LeadDetailsPopup lead={lead} originalLeadNotes={originalLead?.leadNotes} />
        </header>
        <div className={styles.intakeGrid}>
          <LeadDetailsGroup title="Client & Contact" rows={[[CLIENT_TYPE_LABEL, profile?.siteType || lead.siteType], ["Contact 1", phone], ["Email 1", email]]} />
          <LeadDetailsGroup title="Lead & Site" rows={[["Lead Source", lead.leadSource], [LEAD_TYPE_LABEL, getLeadSourceType(lead.leadSource, lead.leadRelationship)], ["Location", location], ["System Type", profile?.systemType || lead.systemType]]} />
        </div>
      </div>
    </section>
    <section id="prospect-panel-work" role="tabpanel" aria-labelledby="prospect-tab-work" hidden={tab !== "work"}>
      <div className={styles.leadActionBar}>
        <div className={`${styles.leadActionGroup} ${styles.contactActions}`} role="group" aria-label="Contact and appointments">
          <ClientContactActions phone={phone} email={email} address={profile?.address ? location : lead.location?.trim()} />
          <button type="button" className={`${styles.boardAction} ${styles.bookCalendar}`} onClick={onBook}><span aria-hidden="true">▦</span> Book in Calendar</button>
        </div>
        <div className={styles.leadActionGroup} role="group" aria-label="Lead actions">
          {status === "Working On It" && <button type="button" className={styles.boardAction} aria-haspopup="dialog"
            disabled={(lead.callAttempt ?? 0) >= 10} onClick={() => setAction("call")}>Record Call</button>}
          <button type="button" className={styles.boardAction} aria-haspopup="dialog" onClick={() => setAction("requirements")}>Edit Lead</button>
          <Link className={styles.boardAction} href={"/client-profile?" + profileParams}>Edit Client Profile</Link>
          <button type="button" className={styles.boardAction} aria-haspopup="dialog" onClick={() => {
            const savedDate = lead.contactDueAt || "";
            onNextActionChange("");
            onFollowUpChange(savedDate && !isContactDateOnly(savedDate) ? toDateTimeInput(savedDate) : "");
            setAction("followUp");
          }}>Set Follow-up</button>
          <button type="button" className={styles.boardAction} aria-haspopup="dialog" onClick={() => setAction("status")}>Change Status</button>
          {missedReview && <button type="button" className={styles.boardAction} aria-haspopup="dialog" onClick={() => setAction("missed")}>Review missed contact</button>}
        </div>
      </div>
      <section className={styles.leadWorkMain} aria-labelledby="lead-notes-heading">
        <header className={styles.leadActivityHeader}>
          <h3 id="lead-notes-heading">Notes</h3>
          <span className={styles.leadStatusBadge}>{prospectStatusLabel(status)}</span>
        </header>
        <form className={`${styles.leadActionFields} ${styles.inlineNoteForm}`} onSubmit={event => {
          event.preventDefault();
          if (!contactMethod || !noteDraft.trim()) return;
          if (!reviewNote) { setReviewNote(true); return; }
          if (onSaveNote(contactMethod)) resetNote();
        }}>
          <label><span>Contact Method</span><select value={contactMethod} disabled={reviewNote} required onChange={event => {
            setContactMethod(leadContactMethods.find(method => method === event.target.value) ?? "");
          }}>
            <option value="">Select a contact method</option>
            {leadContactMethods.map(method => <option key={method}>{method}</option>)}
          </select></label>
          <label><span>Responsible</span><input value={lead.leadOwner} readOnly /></label>
          <label className={styles.leadActionWide}><span>Conversation Notes / Summary</span><textarea value={noteDraft} readOnly={reviewNote} onChange={event => onNoteChange(event.target.value)} required /></label>
          <footer><button type="button" className={styles.boardAction} onClick={reviewNote ? () => setReviewNote(false) : resetNote}>{reviewNote ? "Back to edit" : "Cancel"}</button><button type="submit" className={`${styles.boardAction} ${styles.intakePrimary}`} disabled={!noteDraft.trim() || !contactMethod}>{reviewNote ? "Confirm and save note" : "Review note"}</button></footer>
        </form>
        {message && <p className={styles.leadActionFeedback} role="status">{message}</p>}
        {repStatus(lead.leadStatus) === "Qualified" && <div className={styles.qualifiedNotice}><strong>Qualified prospect</strong><span>This client is ready for Deal Management.</span><Link href={"/deals?" + new URLSearchParams({ rep: lead.leadOwner, dealId: lead.dealNumber ?? dealIdForLead(lead.id) })}>Open Deal Management →</Link></div>}
        <details className={styles.nextActionHistory}>
          <summary>Activity · Next Action &amp; Follow-up History ({nextActionHistory.length})</summary>
          <dl className={styles.leadWorkSummary}>
            <div><dt>Next Action</dt><dd>{lead.nextAction || "—"}</dd></div>
            <div><dt>Follow-up Date &amp; Time</dt><dd>{lead.contactDueAt ? <time dateTime={lead.contactDueAt}>{formatWorkTime(lead.contactDueAt)}</time> : "—"}</dd></div>
          </dl>
          {nextActionHistory.length ? <ol className={styles.savedNotes}>
            {nextActionHistory.map(entry => <li key={entry.id}>
              <header className={styles.nextActionMeta}>
                <span>Recorded <time dateTime={entry.createdAt}>{formatWorkTime(entry.createdAt)}</time></span>
                <strong>{entry.actor}</strong>
              </header>
              <p className={styles.savedNoteText}>{entry.detail}</p>
            </li>)}
          </ol> : <p className={styles.savedNotesEmpty}>No follow-up changes recorded yet.</p>}
        </details>
        <details className={styles.nextActionHistory}>
          <summary>Saved Notes ({notes.length})</summary>
          <Link className={styles.boardAction} href={"/client-activity?" + new URLSearchParams({ view: "rep", rep: lead.leadOwner, leadId: lead.id })}>Open Client Activity Log</Link>
          {notes.length ? <ol className={styles.savedNotes}>
            {notes.map(entry => <li key={entry.id}>
              <dl className={styles.savedNoteDetails}>
                <div><dt>Timestamp</dt><dd><time dateTime={entry.createdAt}>{formatWorkTime(entry.createdAt)}</time></dd></div>
                <div><dt>Contact Method</dt><dd>{entry.contactMethod ?? "—"}</dd></div>
                <div><dt>Responsible</dt><dd>{entry.actor}</dd></div>
              </dl>
              <p className={styles.savedNoteText}>{entry.detail}</p>
            </li>)}
          </ol> : <p className={styles.savedNotesEmpty}>No notes recorded.</p>}
        </details>
      </section>
      {action && <dialog ref={actionDialog} className={styles.intakeDialog} aria-labelledby="prospect-action-title" onClose={() => { setAction(null); setReviewMissedReason(false); }}>
        <header>
          <h2 id="prospect-action-title">{actionTitles[action]}</h2>
          <button type="button" className={styles.boardAction} onClick={() => actionDialog.current?.close()}>Close</button>
        </header>
        <div className={styles.leadActionBody}>
          {action === "requirements" && <LeadPrerequisitesEditor lead={lead} onCancel={() => actionDialog.current?.close()} onSave={values => {
            onSaveLeadDetails(values);
            actionDialog.current?.close();
          }} />}
          {action === "status" && <div className={styles.leadActionFields}>
            <label><span>Lead Status</span><select value={status} onChange={event => {
              const next = event.target.value as LeadStatus;
              actionDialog.current?.close();
              onStatusChange(next);
            }}>{leadStages.map(stage => <option key={stage} value={stage}>{prospectStatusLabel(stage)}</option>)}</select></label>
          </div>}
          {action === "call" && <div className={styles.leadActionFields}>
            <label><span>Call</span><select value={callDraft} onChange={event => onCallChange(Number(event.target.value))}>{Array.from({ length: 10 }, (_, index) => index + 1).map(attempt =>
              <option key={attempt} value={attempt} disabled={attempt !== (lead.callAttempt ?? 0) + 1}>Call {attempt}</option>,
            )}</select></label>
            <label><span>Outcome</span><select value={callOutcome} onChange={event => onCallOutcomeChange(event.target.value)}>
              <option>No answer</option><option>Left message</option><option>Spoke with client</option>
            </select></label>
            <footer><button type="button" className={`${styles.boardAction} ${styles.intakePrimary}`} onClick={() => {
              if (onSaveCall()) actionDialog.current?.close();
            }}>Save Call</button></footer>
          </div>}
          {action === "missed" && missedReview && <form className={styles.leadActionFields} onSubmit={event => {
            event.preventDefault();
            if (!missReasonDraft.trim()) return;
            if (!reviewMissedReason) { setReviewMissedReason(true); return; }
            if (onSaveMissReason()) actionDialog.current?.close();
          }}>
            <div className={styles.leadActionWide}>
              <strong>Contact was due </strong><time dateTime={missedReview.dueAt}>{formatWorkTime(missedReview.dueAt)}</time>
              {missedReview.lateContactAt && <p>Client reached {lateContactDelay(missedReview.dueAt, missedReview.lateContactAt)} · {formatWorkTime(missedReview.lateContactAt)}</p>}
              {missedReview.lateAttemptAt && !missedReview.lateContactAt && <p>Call attempted {lateContactDelay(missedReview.dueAt, missedReview.lateAttemptAt)} · {formatWorkTime(missedReview.lateAttemptAt)}</p>}
            </div>
            <label className={styles.leadActionWide}><span>Reason for missed contact</span>
              <textarea value={missReasonDraft} readOnly={reviewMissedReason} onChange={event => onMissReasonChange(event.target.value)} required />
            </label>
            <footer className={styles.missedReasonActions}>
              <button type="button" className={styles.boardAction} onClick={() => {
                if (reviewMissedReason) setReviewMissedReason(false);
                else actionDialog.current?.close();
              }}>{reviewMissedReason ? "Back to edit" : "Later"}</button>
              <button type="submit" className={`${styles.boardAction} ${styles.intakePrimary}`} disabled={!missReasonDraft.trim()}>
                {reviewMissedReason ? "Send Reason for Review" : "Review reason"}
              </button>
            </footer>
          </form>}
          {action === "followUp" && <form className={styles.leadActionFields} onSubmit={event => {
            event.preventDefault();
            if (onSaveFollowUp()) actionDialog.current?.close();
          }}>
            <label><span>Next Action</span><input value={nextActionDraft} onChange={event => onNextActionChange(event.target.value)} /></label>
            <label><span>Follow-up Date & Time</span><input type="datetime-local"
              value={followUpDraft} onChange={event => onFollowUpChange(event.target.value)} /></label>
            {message && <p className={styles.leadActionWide} role="status">{message}</p>}
            <footer><button type="submit" className={`${styles.boardAction} ${styles.intakePrimary}`}>Save Follow-up</button></footer>
          </form>}
        </div>
      </dialog>}
    </section>
  </div>;
}
