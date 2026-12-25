"use client";

import Image from "next/image";
import { useReviewAdmission } from "@/lib/hosting/browser-admission";
import { hostedReview } from "@/lib/hosting/profile";
import { type FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { CrmSidebarNav } from "@/components/crm-sidebar-nav";
import Link from "@/components/review-link";
import { calculateCommission, calculateCommissionSalePrice, calculateSubmittedCommissionEstimate, commissionPlans, CommissionPlanId, evaluateCommsMonthClose, formatCommissionRate } from "@/lib/commissions.mjs";
import { addCalendarMonths, getSydneyMonthCycle } from "@/lib/month-cycle.mjs";
import { appendCommsHistory, commsHistoryPrefix, readCommsHistory, type CommsChangeDraft, type CommsHistoryEntry, type PaymentStatus, type RawCommsStatus } from "@/lib/comms-history";
import styles from "./commissions.module.css";

type WorkspaceTab = "raw" | "criteria" | "approved";
type RawStatus = RawCommsStatus;
type ApprovedCommsStatus = "Estimated" | "Accurate" | PaymentStatus;
type Assignment = { repName: string; plan: CommissionPlanId | "unassigned"; effectiveFrom: string; status: "Active" | "Needs setup" };
type RawCommission = {
  saleId: string;
  dealId: string;
  clientName: string;
  repName: string;
  plan: CommissionPlanId;
  systemType: string;
  submittedDate: string;
  totalOfp: number;
  repGpPrice: number;
  extraGiven: string;
  addOnGiven: string;
  eaValue: number;
  notes: string;
  contractAvailable: boolean;
  status: RawStatus;
};

const tabs: { id: WorkspaceTab; label: string }[] = [
  { id: "raw", label: "Comms Approval" },
  { id: "criteria", label: "Comms Criteria" },
  { id: "approved", label: "Comms Approved" },
];

const rawCommissionSeed: RawCommission[] = [
  { saleId: "YEG-001214", dealId: "DEAL-001214", clientName: "Aarav Sharma", repName: "Jack", plan: "australian", systemType: "PV + Battery", submittedDate: "2026-10-03", totalOfp: 18800, repGpPrice: 17500, extraGiven: "Battery relocation", addOnGiven: "None", eaValue: 700, notes: "Signed sale received. Review included extra.", contractAvailable: true, status: "Review" },
  { saleId: "YEG-001219", dealId: "DEAL-001219", clientName: "Mia Carter", repName: "Jaya", plan: "australian", systemType: "PV + EV", submittedDate: "2026-10-05", totalOfp: 23600, repGpPrice: 20400, extraGiven: "None", addOnGiven: "EV charger", eaValue: 1600, notes: "EV charger excluded from commission criteria.", contractAvailable: true, status: "Review" },
  { saleId: "YEG-001226", dealId: "DEAL-001226", clientName: "Noah Wilson", repName: "Charisma", plan: "australian", systemType: "PV Only", submittedDate: "2026-10-08", totalOfp: 14200, repGpPrice: 13600, extraGiven: "None", addOnGiven: "None", eaValue: 0, notes: "All signed figures verified.", contractAvailable: true, status: "Approved" },
  { saleId: "YEG-001238", dealId: "DEAL-001238", clientName: "Lucas Martin", repName: "Sam", plan: "overseas", systemType: "PV + Battery + EV", submittedDate: "2026-10-12", totalOfp: 32600, repGpPrice: 29200, extraGiven: "Site allowance", addOnGiven: "EV charger", eaValue: 2600, notes: "Held until signed extra values are confirmed.", contractAvailable: true, status: "Held" },
  { saleId: "YEG-001244", dealId: "DEAL-001244", clientName: "Ethan Brooks", repName: "Phillip", plan: "phillip", systemType: "Cabinet + PV", submittedDate: "2026-10-14", totalOfp: 41800, repGpPrice: 39800, extraGiven: "Included upgrade", addOnGiven: "None", eaValue: 900, notes: "Contract attached for management review.", contractAvailable: true, status: "Review" },
  { saleId: "YEG-001251", dealId: "DEAL-001251", clientName: "Olivia King", repName: "Alex", plan: "overseas", systemType: "Battery Only", submittedDate: "2026-10-16", totalOfp: 15400, repGpPrice: 14900, extraGiven: "None", addOnGiven: "None", eaValue: 0, notes: "Client cancelled before commission approval.", contractAvailable: true, status: "Cancelled" },
];

const groupOrder: { status: RawStatus; label: string; description: string }[] = [
  { status: "Review", label: "Raw · Needs Review", description: "Active management workload" },
  { status: "Approved", label: "Approved", description: "Ready for estimated comms" },
  { status: "Held", label: "Held", description: "Waiting on clarification or evidence" },
  { status: "Cancelled", label: "Cancelled", description: "Retained for audit only" },
];

const criteriaOrder: CommissionPlanId[] = ["australian", "phillip", "overseas", "nonSales"];
const money = new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD", maximumFractionDigits: 0 });
const displayDate = new Intl.DateTimeFormat("en-AU", { day: "2-digit", month: "short", year: "numeric", timeZone: "Australia/Sydney" });
const currentSydneyCycle = getSydneyMonthCycle();
const emptyRawFilters = { rawSearch: "", statusFilter: "All" as RawStatus | "All", fromDate: "", toDate: "" };
const emptyApprovedFilters = { search: "", from: "", to: "", payMonth: "", rep: "All", status: "All" as ApprovedCommsStatus | "All" };
const rawColumns = ["Sale ID", "Client", "Rep", "System Type", "Submitted", "Total OFP", "Status"];

const planNotes: Record<CommissionPlanId, { code: string; current: string }> = {
  australian: { code: "SALARY-4-5", current: "Jack, Jaya, Charisma, Nathan" },
  phillip: { code: "CONTRACTOR-8", current: "Phillip" },
  overseas: { code: "OVERSEAS-1.2-2", current: "Alex, Sam" },
  nonSales: { code: "NON-SALES-5", current: "Names to be assigned later" },
};

const initialAssignments: Assignment[] = [
  { repName: "Jack", plan: "australian", effectiveFrom: "01 Oct 2026", status: "Active" },
  { repName: "Jaya", plan: "australian", effectiveFrom: "01 Oct 2026", status: "Active" },
  { repName: "Charisma", plan: "australian", effectiveFrom: "01 Oct 2026", status: "Active" },
  { repName: "Alex", plan: "overseas", effectiveFrom: "01 Oct 2026", status: "Active" },
  { repName: "Sam", plan: "overseas", effectiveFrom: "01 Oct 2026", status: "Active" },
  { repName: "Phillip", plan: "phillip", effectiveFrom: "01 Oct 2026", status: "Active" },
  { repName: "Nathan", plan: "australian", effectiveFrom: "01 Oct 2026", status: "Active" },
  { repName: "Vick", plan: "unassigned", effectiveFrom: "—", status: "Needs setup" },
];

function matchesRawFilters(sale: RawCommission, filters: {
  rawSearch: string;
  statusFilter: RawStatus | "All";
  fromDate: string;
  toDate: string;
}) {
  const { rawSearch, statusFilter, fromDate, toDate } = filters;
  const term = rawSearch.trim().toLowerCase();
  const matchesTerm = !term || [sale.saleId, sale.dealId, sale.clientName, sale.repName, sale.systemType, sale.status]
    .some((value) => value.toLowerCase().includes(term));
  return matchesTerm && (statusFilter === "All" || sale.status === statusFilter) &&
    (!fromDate || sale.submittedDate >= fromDate) && (!toDate || sale.submittedDate <= toDate);
}

function ConfirmCommsChange({ change, onCancel, onConfirm }: {
  change: CommsChangeDraft;
  onCancel: () => void;
  onConfirm: () => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [step, setStep] = useState(1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { dialog.current?.showModal(); }, []);

  async function submit() {
    if (step === 1) {
      setStep(2);
      return;
    }
    if (saving || error) return;
    setSaving(true);
    try { await onConfirm(); }
    catch (failure) {
      setError(failure instanceof Error ? failure.message : "The change could not be recorded.");
      setSaving(false);
    }
  }

  return <dialog ref={dialog} className={styles.changeDialog} aria-labelledby="comms-confirm-title" onCancel={event => {
    event.preventDefault();
    if (!saving) onCancel();
  }}>
    <p>Step {step} of 2</p>
    <h2 id="comms-confirm-title">{step === 1 ? "Review Comms change" : "Confirm Comms change"}</h2>
    <p>{change.target} · {change.field}</p>
    <dl><div><dt>Current</dt><dd>{change.previous}</dd></div><div><dt>Proposed</dt><dd>{change.next}</dd></div></dl>
    {error && <p role="alert">{error}</p>}
    <footer>
      <button type="button" disabled={saving} autoFocus onClick={onCancel}>Cancel</button>
      {step === 2 && <button type="button" disabled={saving || Boolean(error)} onClick={() => setStep(1)}>Back</button>}
      <button type="button" disabled={saving || Boolean(error)} onClick={() => void submit()}>{step === 1 ? "Continue to confirmation" : "Confirm and record"}</button>
    </footer>
  </dialog>;
}

export default function CompanyCommissionsPage() {
  const { open: admitSelection, cancel: cancelSelection } = useReviewAdmission();
  const [mobileNav, setMobileNav] = useState(false);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("raw");
  const [history, setHistory] = useState<CommsHistoryEntry[]>([]);
  const [pendingChange, setPendingChange] = useState<{ change: CommsChangeDraft; reviewedHistory: CommsHistoryEntry[] }>();
  const [historyNotice, setHistoryNotice] = useState("");
  const [rawDraft, setRawDraft] = useState({ ...emptyRawFilters, fromDate: currentSydneyCycle.start, toDate: currentSydneyCycle.end });
  const [rawFilters, setRawFilters] = useState(rawDraft);
  const [activeSaleId, setActiveSaleId] = useState(rawCommissionSeed[0].saleId);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<RawStatus, boolean>>({ Review: false, Approved: true, Held: true, Cancelled: true });
  const [selectedRep, setSelectedRep] = useState("Nathan");
  const [criteriaDraft, setCriteriaDraft] = useState("");
  const [criteriaSearch, setCriteriaSearch] = useState("");
  const [newRepName, setNewRepName] = useState("");
  const [selectedPlan, setSelectedPlan] = useState<CommissionPlanId>("australian");
  const [effectiveFrom, setEffectiveFrom] = useState("2026-11");
  const [approvedDraft, setApprovedDraft] = useState({
    ...emptyApprovedFilters, from: currentSydneyCycle.start, to: currentSydneyCycle.end,
    payMonth: addCalendarMonths(currentSydneyCycle.month, 2),
  });
  const [appliedApprovedFilters, setAppliedApprovedFilters] = useState(approvedDraft);
  const { search: approvedSearch, from: approvedFromDate, to: approvedToDate, payMonth: approvedPayMonth,
    rep: approvedRep, status: approvedStatusFilter } = appliedApprovedFilters;
  useEffect(() => {
    function refresh() {
      try { setHistory(readCommsHistory()); }
      catch { setHistoryNotice("Comms history is unavailable in this browser."); }
    }
    function onStorage(event: StorageEvent) {
      if (!event.key || event.key.startsWith(commsHistoryPrefix)) refresh();
    }
    refresh();
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const { rawCommissions, assignments, balancedMonths, approvedStatusOverrides } = useMemo(() => {
    const approvals = new Map<string, RawStatus>();
    const approvedStatusOverrides = new Map<string, PaymentStatus>();
    const balancedMonths = new Set<string>();
    const assignments = new Map(initialAssignments.map(item => [item.repName.toLowerCase(), item]));
    for (const entry of history) {
      switch (entry.field) {
        case "Approval status": approvals.set(entry.target, entry.next); break;
        case "Payment status": approvedStatusOverrides.set(entry.target, entry.next); break;
        case "Month balance": balancedMonths.add(entry.target); break;
        case "Comms criteria": assignments.set(entry.target.toLowerCase(), {
          repName: entry.target, plan: entry.plan, effectiveFrom: entry.effectiveFrom, status: "Active",
        }); break;
      }
    }
    return {
      rawCommissions: rawCommissionSeed.map(sale => ({ ...sale, status: approvals.get(sale.saleId) ?? sale.status })),
      assignments: [...assignments.values()].sort((a, b) => a.repName.localeCompare(b.repName)),
      balancedMonths, approvedStatusOverrides,
    };
  }, [history]);
  const visibleAssignments = assignments.filter(item => {
    const term = criteriaSearch.trim().toLowerCase();
    const plan = item.plan === "unassigned" ? "Not assigned" : commissionPlans[item.plan].label;
    return !term || [item.repName, plan, item.status, item.effectiveFrom].some(value => value.toLowerCase().includes(term));
  });

  const pricingFor = (sale: RawCommission) => calculateCommissionSalePrice({ signedSaleTotal: sale.totalOfp, approvedSalePrice: sale.totalOfp, repGpPrice: sale.repGpPrice, chargedAddOns: 0, freeAddOns: sale.eaValue, evValue: 0 });
  const originalEstimateFor = (sale: RawCommission) => calculateSubmittedCommissionEstimate({ plan: sale.plan, submittedCommissionBase: Math.max(sale.totalOfp - sale.eaValue, 0), targetMet: false }).originalEstimatedCommission;
  const visibleRawCommissions = useMemo(() => rawCommissions.filter(sale => matchesRawFilters(sale, rawFilters)), [rawCommissions, rawFilters]);

  function applyRawFilters(next: typeof rawFilters) {
    cancelSelection();
    if (hostedReview && activeSaleId && !rawCommissions.some((sale) => sale.saleId === activeSaleId && matchesRawFilters(sale, next))) {
      setActiveSaleId("");
    }
    setRawFilters(next);
  }

  function selectTab(tab: WorkspaceTab) {
    if (tab === activeTab) {
      cancelSelection();
      if (tab === "approved") setApprovedDraft(appliedApprovedFilters);
      return;
    }
    void admitSelection(() => {
      if (activeTab === "approved") setApprovedDraft(appliedApprovedFilters);
      setActiveTab(tab);
    });
  }

  function toggleGroup(status: RawStatus, collapsed: boolean) {
    const update = () => setCollapsedGroups((current) => ({ ...current, [status]: !collapsed }));
    if (collapsed) {
      void admitSelection(update);
      return;
    }
    cancelSelection();
    update();
  }

  const rawSummary = useMemo(() => ({
    review: visibleRawCommissions.filter((sale) => sale.status === "Review").length,
    approved: visibleRawCommissions.filter((sale) => sale.status === "Approved").length,
    held: visibleRawCommissions.filter((sale) => sale.status === "Held").length,
    cancelled: visibleRawCommissions.filter((sale) => sale.status === "Cancelled").length,
  }), [visibleRawCommissions]);

  const updateRawStatus = (sale: RawCommission, status: RawStatus) => {
    if (sale.status !== status) reviewChange({ field: "Approval status", target: sale.saleId, previous: sale.status, next: status });
  };

  const clearFilters = () => {
    setRawDraft(emptyRawFilters);
    applyRawFilters(emptyRawFilters);
  };
  const payMonthFor = (submittedDate: string) => {
    const payDate = new Date(`${submittedDate}T12:00:00+11:00`);
    payDate.setMonth(payDate.getMonth() + 2);
    return `${payDate.getFullYear()}-${String(payDate.getMonth() + 1).padStart(2, "0")}`;
  };
  const commsMonthFor = (submittedDate: string) => submittedDate.slice(0, 7);
  const monthCloseFor = (month: string, balanced = balancedMonths.has(month)) => evaluateCommsMonthClose({
    approvalStatuses: rawCommissions.filter((sale) => commsMonthFor(sale.submittedDate) === month).map((sale) => sale.status),
    managementBalanced: balanced,
  });
  const monthPeriodLabel = (monthValue: string) => {
    if (!monthValue) return "All pay periods";
    const [year, month] = monthValue.split("-").map(Number);
    const first = new Date(`${monthValue}-01T12:00:00+11:00`);
    const last = new Date(year, month, 0, 12);
    return `${displayDate.format(first)} – ${displayDate.format(last)}`;
  };
  const approvedRecords = useMemo(() => rawCommissions.filter((sale) => sale.status === "Approved").map((sale) => {
    const pricing = pricingFor(sale);
    const calculation = calculateCommission({ saleId: sale.saleId, dealId: sale.dealId, clientName: sale.clientName, repName: sale.repName, systemType: sale.systemType, plan: sale.plan, submittedDate: sale.submittedDate, soldPrice: pricing.commissionSalePrice, nonCommissionableValue: sale.eaValue, targetMet: false, nextPayrun: payMonthFor(sale.submittedDate), status: "Estimated", commissionApprovalStatus: "Approved" });
    const originalEstimate = originalEstimateFor(sale);
    const managementApprovedComms = calculation.estimatedCommission ?? 0;
    const commsDifference = originalEstimate - managementApprovedComms;
    const month = commsMonthFor(sale.submittedDate);
    const automaticallyAccurate = monthCloseFor(month).canMarkAccurate;
    const override = approvedStatusOverrides.get(sale.saleId);
    const status: ApprovedCommsStatus = override ?? (automaticallyAccurate ? "Accurate" : "Estimated");
    const accurate = status === "Accurate" || status === "Ready for Payment" || status === "Paid" ? managementApprovedComms : null;
    return { sale, pricing, originalEstimate, managementApprovedComms, commsDifference, accurate, status, payMonth: payMonthFor(sale.submittedDate), commsMonth: month };
  }), [approvedStatusOverrides, balancedMonths, rawCommissions]);
  const visibleApprovedRecords = useMemo(() => {
    const term = approvedSearch.trim().toLowerCase();
    return approvedRecords.filter(({ sale, payMonth }) => {
      const matchesSearch = !term || [sale.saleId, sale.clientName, sale.repName, sale.systemType].some((value) => value.toLowerCase().includes(term));
      return matchesSearch && (!approvedFromDate || sale.submittedDate >= approvedFromDate) && (!approvedToDate || sale.submittedDate <= approvedToDate) && (!approvedPayMonth || payMonth === approvedPayMonth) && (approvedRep === "All" || sale.repName === approvedRep) && (approvedStatusFilter === "All" || approvedRecords.find((record) => record.sale.saleId === sale.saleId)?.status === approvedStatusFilter);
    });
  }, [approvedFromDate, approvedPayMonth, approvedRecords, approvedRep, approvedSearch, approvedStatusFilter, approvedToDate]);
  const approvedSummary = useMemo(() => ({
    estimate: visibleApprovedRecords.reduce((sum, record) => sum + record.originalEstimate, 0),
    accurate: visibleApprovedRecords.reduce((sum, record) => sum + (record.accurate ?? 0), 0),
    paid: visibleApprovedRecords.reduce((sum, record) => sum + (record.status === "Paid" ? record.accurate ?? 0 : 0), 0),
    reps: approvedRep === "All" ? [...new Set([...assignments.map((assignment) => assignment.repName), "Vick"])] : [approvedRep],
  }), [approvedRep, assignments, visibleApprovedRecords]);
  const approvedPayMonths = useMemo(() => [...new Set(approvedRecords.map((record) => record.payMonth))].sort(), [approvedRecords]);
  const selectedCommsMonth = approvedFromDate && approvedToDate && commsMonthFor(approvedFromDate) === commsMonthFor(approvedToDate) ? commsMonthFor(approvedFromDate) : "";
  const selectedMonthClose = selectedCommsMonth ? monthCloseFor(selectedCommsMonth) : null;
  const selectedMonthPrecheck = selectedCommsMonth ? monthCloseFor(selectedCommsMonth, true) : null;
  const confirmMonthBalanced = () => {
    if (!selectedCommsMonth || balancedMonths.has(selectedCommsMonth) || !selectedMonthPrecheck?.canMarkAccurate) return;
    reviewChange({ field: "Month balance", target: selectedCommsMonth, previous: "Pending", next: "Confirmed" });
  };
  const updateApprovedStatus = (saleId: string, currentStatus: ApprovedCommsStatus, nextStatus: ApprovedCommsStatus) => {
    if (currentStatus === nextStatus) return;
    if (nextStatus === "Non-Payable" || (nextStatus === "Ready for Payment" && currentStatus === "Accurate") ||
      (nextStatus === "Paid" && currentStatus === "Ready for Payment")) {
      reviewChange({ field: "Payment status", target: saleId, previous: currentStatus, next: nextStatus });
    }
  };
  const updateApprovedFilters = (changes: Partial<typeof approvedDraft>) => {
    setApprovedDraft(current => ({ ...current, ...changes }));
  };
  const clearApprovedFilters = () => {
    setApprovedDraft(emptyApprovedFilters);
    void admitSelection(() => setAppliedApprovedFilters(emptyApprovedFilters));
  };
  const applyCriteria = (event: FormEvent) => {
    event.preventDefault();
    const repName = selectedRep === "new" ? newRepName.trim() : selectedRep;
    if (!repName || !effectiveFrom) return;
    const date = displayDate.format(new Date(`${effectiveFrom}-01T12:00:00+11:00`));
    const previous = assignments.find(item => item.repName.toLowerCase() === repName.toLowerCase());
    if (previous?.plan === selectedPlan && previous.effectiveFrom === date) return;
    reviewChange({
      field: "Comms criteria", target: previous?.repName ?? repName,
      previous: previous && previous.plan !== "unassigned" ? `${commissionPlans[previous.plan].label} from ${previous.effectiveFrom}` : "Not assigned",
      next: `${commissionPlans[selectedPlan].label} from ${date}`, plan: selectedPlan, effectiveFrom: date,
    });
  };

  function reviewChange(change: CommsChangeDraft) {
    setPendingChange({ change, reviewedHistory: history });
  }

  async function confirmChange() {
    if (!pendingChange) return;
    const { change, reviewedHistory } = pendingChange;
    setHistory(await appendCommsHistory(change, reviewedHistory));
    setHistoryNotice(`${change.field} change recorded for ${change.target}.`);
    setPendingChange(undefined);
    if (change.field === "Approval status") {
      setActiveSaleId("");
      setCollapsedGroups(current => ({ ...current, [change.next]: change.next !== "Review" }));
    }
    if (change.field === "Comms criteria" && selectedRep === "new") {
      setSelectedRep(change.target);
      setNewRepName("");
    }
  }

  return <main className={styles.app} data-comms-management="" data-mobile-nav={mobileNav}>
    <aside className={styles.sidebar} id="comms-menu"><div className={styles.logo}><Image src="/yello-energy-group-logo.jpg" alt="Yello Energy Group" width={529} height={139} priority /></div><CrmSidebarNav active="commissions" view="management" /></aside>
    <section className={styles.workspace}>
      <header className={styles.topbar}><div><span>COMPANY VIEW</span><strong>Comms Management</strong></div><button type="button" className={styles.mobileMenu} aria-controls="comms-menu" aria-expanded={mobileNav} onClick={() => setMobileNav(open => !open)}>Menu</button><div className={styles.period}><span>CONTROLLED WORKFLOW</span><strong>Approve · Apply Criteria · Confirm Comms</strong></div></header>
      <nav className={styles.tabs} aria-label="Comms workspace">{tabs.map((tab) => <button key={tab.id} type="button" aria-pressed={activeTab === tab.id} className={activeTab === tab.id ? styles.activeTab : ""} onClick={() => selectTab(tab.id)}>{tab.label}</button>)}</nav>
      <div className={styles.content}>
        <div className={styles.historyLink}>
          {historyNotice && <span role="status">{historyNotice}</span>}
          <Link href="/audit-reports#comms-activity">View Comms change history</Link>
        </div>
        {activeTab === "raw" && <>
          <section className={styles.rawToolbar}>
            <div><span>COMMS APPROVAL REGISTER</span><h1>Submitted Sales Awaiting Comms Approval</h1></div>
            <form className={styles.rawFilters} onSubmit={event => { event.preventDefault(); applyRawFilters(rawDraft); }}>
              <label className={styles.searchField}><span>Search</span><input type="search" value={rawDraft.rawSearch} onChange={event => setRawDraft({ ...rawDraft, rawSearch: event.target.value })} placeholder="Sale ID, client, rep or system" /></label>
              <label><span>From</span><input type="date" value={rawDraft.fromDate} max={rawDraft.toDate || undefined} onChange={event => setRawDraft({ ...rawDraft, fromDate: event.target.value })} /></label>
              <label><span>To</span><input type="date" value={rawDraft.toDate} min={rawDraft.fromDate || undefined} onChange={event => setRawDraft({ ...rawDraft, toDate: event.target.value })} /></label>
              <label><span>Status</span><select value={rawDraft.statusFilter} onChange={event => setRawDraft({ ...rawDraft, statusFilter: event.target.value as RawStatus | "All" })}><option>All</option><option>Review</option><option>Approved</option><option>Held</option><option>Cancelled</option></select></label>
              <button type="submit" className={styles.submitFilters}>Submit</button>
              <button type="button" onClick={clearFilters}>Clear</button>
            </form>
          </section>

          <section className={styles.compactSummary} aria-label="Comms workload"><article><span>Review</span><strong>{rawSummary.review}</strong></article><article className={styles.approvedSquare}><span>Approved</span><strong>{rawSummary.approved}</strong></article><article className={styles.heldSquare}><span>Held</span><strong>{rawSummary.held}</strong></article><article className={styles.cancelledSquare}><span>Cancelled</span><strong>{rawSummary.cancelled}</strong></article></section>

          <section className={styles.workQueue}>
            {groupOrder.map((group) => {
              const rows = visibleRawCommissions.filter((sale) => sale.status === group.status);
              const collapsed = collapsedGroups[group.status];
              return <section key={group.status} className={`${styles.statusGroup} ${styles[`group${group.status}`]}`}>
                <button type="button" className={styles.groupHeading} aria-expanded={!collapsed} onClick={() => toggleGroup(group.status, collapsed)}><span><b>{group.label}</b><small>{group.description}</small></span><strong>{rows.length}</strong><i aria-hidden="true">{collapsed ? "+" : "−"}</i></button>
                {!collapsed && <div className={styles.groupRows}>{rows.length === 0 ? <p className={styles.groupEmpty}>No sales match this period and filter.</p> : <>
                  <div className={styles.saleColumns} aria-hidden="true">{rawColumns.map(label => <span key={label}>{label}</span>)}<span /></div>
                  {rows.map((sale) => {
                  const pricing = pricingFor(sale);
                  const open = activeSaleId === sale.saleId;
                  return <article key={sale.saleId} className={open ? styles.openSale : ""}>
                    <button type="button" className={styles.saleRow} aria-expanded={open} onClick={() => {
                      if (open) {
                        cancelSelection();
                        setActiveSaleId("");
                      } else void admitSelection(() => setActiveSaleId(sale.saleId));
                    }}>
                      <span><b>{sale.saleId}</b></span><span><b>{sale.clientName}</b></span><span>{sale.repName}</span><span>{sale.systemType}</span><span>{displayDate.format(new Date(`${sale.submittedDate}T12:00:00+11:00`))}</span><span>{money.format(sale.totalOfp)}</span><span><b className={styles.rowStatus}>{sale.status}</b></span><i aria-hidden="true">{open ? "−" : "+"}</i>
                    </button>
                    {open && <div className={styles.saleReview}>
                      <div className={styles.reviewFields}>
                        <span><small>Original Estimated Comms</small><b>{money.format(originalEstimateFor(sale))}</b></span><span><small>Comms Status</small><b className={styles.pendingValue}>Estimated · Locked</b></span><span><small>Rep GP Price</small><b>{money.format(sale.repGpPrice)}</b></span><span><small>Safeguard</small><b className={pricing.gpShortfall ? styles.failText : styles.passText}>{pricing.gpShortfall ? "Below Rep GP" : "Safe"}</b></span><span><small>GP Difference</small><b>{money.format(pricing.gpShortfall)}</b></span><span><small>Extra Given</small><b>{sale.extraGiven}</b></span><span><small>Add-on Given</small><b>{sale.addOnGiven}</b></span><span><small>E + A Value</small><b>{money.format(sale.eaValue)}</b></span><span><small>Final Approved Price</small><b>{money.format(pricing.commissionSalePrice)}</b></span><span><small>Comms Criteria</small><b>{commissionPlans[sale.plan].label}</b></span>
                      </div>
                      <div className={styles.reviewNotes}><p><small>Notes</small><b>{sale.notes}</b></p><button type="button" disabled={!sale.contractAvailable}>{sale.contractAvailable ? "Open Sale Contract" : "Contract Missing"}</button></div>
                      <div className={styles.rowActions}><button type="button" className={styles.approveButton} disabled={sale.status === "Approved"} onClick={() => updateRawStatus(sale, "Approved")}>Approve</button><button type="button" disabled={sale.status === "Review"} onClick={() => updateRawStatus(sale, "Review")}>Review</button><button type="button" disabled={sale.status === "Held"} onClick={() => updateRawStatus(sale, "Held")}>Hold</button><button type="button" disabled={sale.status === "Cancelled"} onClick={() => updateRawStatus(sale, "Cancelled")}>Cancel Sale</button></div>
                    </div>}
                  </article>;
                })}</>}</div>}
              </section>;
            })}
          </section>

          <aside className={styles.safety}><strong>Management only</strong><span>Reps cannot see Rep GP Price, GP Difference or the safeguard calculation. Production status changes must be server-authorised and written to the permanent audit log.</span></aside>
        </>}

        {activeTab === "criteria" && <>
          <section className={styles.setupHero}><span>COMMS CRITERIA</span><h1>Four Clear Structures. One Controlled Assignment.</h1><p>Each person receives one effective-dated criterion. Sale Submission locks the original estimate; management approval creates the corrected Comms result.</p></section>
          <section className={styles.approvalFlow}><div><span>1</span><p><b>Sale Submitted</b>Raw Comms and the locked Original Estimate are created.</p></div><div><span>2</span><p><b>Management Approval</b>Safeguard, extras and contract are checked.</p></div><div><span>3</span><p><b>Approved Comms Calculated</b>The corrected amount and permanent difference are recorded.</p></div></section>
          <section className={styles.typeGrid} aria-label="Comms criteria">{criteriaOrder.map((planId, index) => { const plan = commissionPlans[planId]; const note = planNotes[planId]; const isNonSales = planId === "nonSales"; const isFlat = planId === "phillip" || isNonSales; return <article key={planId} className={selectedPlan === planId ? styles.selectedType : ""}><header><span>CRITERIA {index + 1}</span><b>{note.code}</b></header><h2>{plan.label}</h2><div className={styles.rates}><p><strong>{formatCommissionRate(plan.baseRate)}</strong><span>{isFlat ? "Flat Comms" : "Standard Comms"}</span></p><p><strong>{isNonSales ? "None" : formatCommissionRate(plan.targetRate)}</strong><span>{isNonSales ? "Target Required" : planId === "phillip" ? "Flat Comms" : "Target Comms"}</span></p></div><ul>{isNonSales ? <><li>No minimum sales commitment or target</li><li>One lowest-comms eligible sale per applicable week earns no comms</li><li>System Add-ons and EV Chargers earn no comms</li><li>Management approval is required before calculation</li><li>Comms are paid in the second month after sale</li></> : <><li>{planId === "phillip" ? "No base salary · flat contractor rate" : "Monthly target controls the higher rate"}</li><li>System Add-ons and EV Chargers earn no comms</li><li>Included items reduce Effective Deal Value</li><li>Below Rep GP reduces Final Approved Price</li><li>Two-month pay-run delay</li></>}</ul><p className={styles.current}><span>Currently assigned</span>{note.current}</p><button type="button" onClick={() => setSelectedPlan(planId)}>{selectedPlan === planId ? "Selected for Assignment" : "Use This Criteria"}</button></article>; })}</section>
          <section className={styles.rulesPage}><span>ALL COMMS RULES</span><h1>Rules Applied to Every Comms Record</h1><div><article><b>Locked Submission Estimate</b><p>Sale Submission creates Raw Comms and an immutable Original Estimated Comms amount. It is not approval or entitlement.</p></article><article><b>Approval Gate</b><p>Only management approval creates Management-Approved Comms and sends the sale into Comms Approved.</p></article><article><b>Protected GP</b><p>Any shortfall below Rep GP Price reduces Final Approved Price dollar-for-dollar.</p></article><article><b>Add-ons and EV</b><p>System Add-ons and EV Chargers earn no comms. Included items reduce Effective Deal Value.</p></article><article><b>No-Comms Sales</b><p>For salary and overseas reps, one lowest-comms eligible sale is excluded per applicable week at month-end.</p></article><article><b>Payment Timing</b><p>Comms are scheduled two calendar months after the sale month.</p></article><article><b>Permanent Difference</b><p>Original Estimate minus Management-Approved Comms measures pricing-error impact before month-end rules.</p></article><article><b>Audit Protection</b><p>Signed values and the original estimate are never overwritten. Every approval keeps its actor, date, time and rule version.</p></article><article className={styles.pendingRule}><b>Still to Confirm</b><p>Monthly target values, contractor weekly exclusion, GST basis, exact payroll date, cancellations and clawbacks.</p></article></div></section>
          <section className={styles.assignmentPanel}><div className={styles.assignmentCopy}><span>REP COMMS SETUP</span><h2>Apply Comms Criteria</h2><p>Changes create new effective-dated history and never rewrite earlier sales.</p></div><form onSubmit={applyCriteria}><label><span>Rep Name</span><select value={selectedRep} onChange={(event) => setSelectedRep(event.target.value)}>{assignments.map((item) => <option key={item.repName} value={item.repName}>{item.repName}</option>)}<option value="new">+ Add New Rep</option></select></label>{selectedRep === "new" && <label><span>New Rep Name</span><input value={newRepName} onChange={(event) => setNewRepName(event.target.value)} placeholder="Enter rep name" required /></label>}<label><span>Comms Criteria</span><select value={selectedPlan} onChange={(event) => setSelectedPlan(event.target.value as CommissionPlanId)}><option value="australian">Salary Comms — 4% / 5%</option><option value="phillip">Contractor No Base — 8%</option><option value="overseas">Overseas Contractors — 1.2% / 2%</option><option value="nonSales">Non Sales-Rep Comms — Flat 5%</option></select></label><label><span>Effective From</span><input type="month" value={effectiveFrom} onChange={(event) => setEffectiveFrom(event.target.value)} required /></label><button type="submit">Apply Criteria</button></form></section>
          <section className={styles.assignmentRegister}>
            <div className={styles.registerHeading}><h2>Rep Comms Criteria</h2></div>
            <form className={`${styles.rawFilters} ${styles.criteriaFilters}`} onSubmit={event => {
              event.preventDefault();
              setCriteriaSearch(criteriaDraft);
            }}>
              <label><span>Search criteria</span><input type="search" placeholder="Rep, criteria or status" value={criteriaDraft} onChange={event => setCriteriaDraft(event.target.value)} /></label>
              <button type="submit" className={styles.submitFilters}>Submit</button>
              <button type="button" onClick={() => { setCriteriaDraft(""); setCriteriaSearch(""); }}>Clear</button>
            </form>
            <div className={styles.tableWrap}><table>
              <thead><tr><th>Rep Name</th><th>Comms Criteria</th><th>Standard Comms</th><th>Target Comms</th><th>Effective From</th><th>Status</th></tr></thead>
              <tbody>
                {visibleAssignments.map(item => {
                  const plan = item.plan === "unassigned" ? null : commissionPlans[item.plan];
                  return <tr key={item.repName}>
                    <td><b>{item.repName}</b></td><td>{plan?.label ?? "Not assigned"}</td>
                    <td>{plan ? formatCommissionRate(plan.baseRate) : "—"}</td><td>{plan ? formatCommissionRate(plan.targetRate) : "—"}</td>
                    <td>{item.effectiveFrom}</td><td><span className={styles.commsStatus}>{item.status}</span></td>
                  </tr>;
                })}
                {!visibleAssignments.length && <tr><td colSpan={6}>No criteria assignments match the search.</td></tr>}
              </tbody>
            </table></div>
          </section>
        </>}

        {activeTab === "approved" && <>
          <section className={styles.approvedToolbar}>
            <div><span>MANAGEMENT-APPROVED SALES ONLY</span><h1>Comms Approved</h1><p><b>Only Approved sales enter Comms Approved and become accountable for Comms.</b> Review, Held and Cancelled sales remain outside every Comms calculation.</p></div>
            <form className={styles.approvedFilters} onSubmit={event => { event.preventDefault(); void admitSelection(() => setAppliedApprovedFilters(approvedDraft)); }}>
              <label className={styles.approvedSearch}><span>Search</span><input type="search" value={approvedDraft.search} onChange={(event) => updateApprovedFilters({ search: event.target.value })} placeholder="Sale ID, client, rep or system" /></label>
              <label><span>From</span><input type="date" value={approvedDraft.from} max={approvedDraft.to || undefined} onChange={(event) => updateApprovedFilters({ from: event.target.value })} /></label>
              <label><span>To</span><input type="date" value={approvedDraft.to} min={approvedDraft.from || undefined} onChange={(event) => updateApprovedFilters({ to: event.target.value })} /></label>
              <label><span>Pay Period</span><select value={approvedDraft.payMonth} onChange={(event) => updateApprovedFilters({ payMonth: event.target.value })}><option value="">All Pay Periods</option>{approvedPayMonths.map((month) => <option key={month} value={month}>{monthPeriodLabel(month)}</option>)}</select></label>
              <label><span>Rep Name</span><select value={approvedDraft.rep} onChange={(event) => updateApprovedFilters({ rep: event.target.value })}><option>All</option>{assignments.map((item) => <option key={item.repName}>{item.repName}</option>)}</select></label>
              <label><span>Status</span><select value={approvedDraft.status} onChange={(event) => updateApprovedFilters({ status: event.target.value as ApprovedCommsStatus | "All" })}><option>All</option><option>Estimated</option><option>Accurate</option><option>Non-Payable</option><option>Ready for Payment</option><option>Paid</option></select></label>
              <button type="submit" className={styles.approvedSubmit}>Submit</button><button type="button" onClick={clearApprovedFilters}>Clear</button>
            </form>
          </section>
          <section className={styles.monthCloseGate} aria-label="Comms month close gate">
            <div><span>MONTH-CLOSE AUTOMATION</span><h2>{selectedCommsMonth ? monthPeriodLabel(selectedCommsMonth) : "Select one complete Comms month"}</h2><p>The system can label Approved sales Accurate only after management balances the month and Comms Approval has no Review or Held sales.</p></div>
            <div className={styles.closeChecks}>
              <p><span>Manual approvals</span><strong>{selectedMonthClose?.approvedCount ?? "—"}</strong></p>
              <p><span>Review / Held</span><strong className={selectedMonthClose?.unresolvedCount ? styles.blockedCount : styles.clearCount}>{selectedMonthClose?.unresolvedCount ?? "—"}</strong></p>
              <p><span>Month balance</span><strong>{balancedMonths.has(selectedCommsMonth) ? "Confirmed" : "Pending"}</strong></p>
            </div>
            <button type="button" disabled={!selectedCommsMonth || !selectedMonthPrecheck?.canMarkAccurate || balancedMonths.has(selectedCommsMonth)} onClick={confirmMonthBalanced}>{balancedMonths.has(selectedCommsMonth) ? "Month Accurate" : "Confirm Month Balanced"}</button>
            <small>{selectedMonthClose?.canMarkAccurate ? "Gate passed. Approved sales are Accurate." : selectedMonthPrecheck?.blockers[0] ?? "Use From and To dates within the same month."}</small>
          </section>
          <section className={styles.approvedTotals} aria-label="Approved comms totals">
            <article><span>Estimated Comms</span><strong>{money.format(approvedSummary.estimate)}</strong></article>
            <article><span>Accurate Comms</span><strong>{money.format(approvedSummary.accurate)}</strong></article>
            <article><span>Paid</span><strong>{money.format(approvedSummary.paid)}</strong></article>
            <article><span>Balance</span><strong>{approvedSummary.accurate ? money.format(approvedSummary.accurate - approvedSummary.paid) : "Pending"}</strong></article>
            <article><span>Comms Month</span><strong>{approvedFromDate && approvedToDate ? `${displayDate.format(new Date(`${approvedFromDate}T12:00:00+11:00`))} – ${displayDate.format(new Date(`${approvedToDate}T12:00:00+11:00`))}` : "All Dates"}</strong></article>
            <article><span>Pay Period</span><strong>{approvedPayMonth ? monthPeriodLabel(approvedPayMonth) : "Not Finalised"}</strong></article>
          </section>
          <section className={styles.repCommsSummary}>
            <header><span>COMMS MADE BY REP</span><h2>Original Estimated Comms</h2><p>The submitted estimate is permanently locked. Filters change which sales are included, but approval and month-end processing never rewrite the original value.</p></header>
            <div>{approvedSummary.reps.map((repName) => { const estimate = visibleApprovedRecords.filter((record) => record.sale.repName === repName).reduce((sum, record) => sum + record.originalEstimate, 0); return <article key={repName}><span>{repName} Comms</span><p><small>Original Estimate</small><b>{money.format(estimate)}</b></p></article>; })}</div>
          </section>
          <section className={styles.repCommsSummary}>
            <header><span>COMMS MADE BY REP</span><h2>Accurate Comms</h2><p>Accurate values are recorded only after month-end checks, exclusions and approvals are complete.</p></header>
            <div>{approvedSummary.reps.map((repName) => { const accurateRecords = visibleApprovedRecords.filter((record) => record.sale.repName === repName && record.accurate !== null); const accurate = accurateRecords.reduce((sum, record) => sum + (record.accurate ?? 0), 0); return <article key={repName}><span>{repName} Comms</span><p><small>Accurate</small><b>{accurateRecords.length ? money.format(accurate) : "Pending"}</b></p></article>; })}</div>
          </section>
          <section className={styles.approvedRegister}>
            <header><span>APPROVED SALE RECORDS</span><h2>Approved Comms Details</h2></header>
            <div className={styles.approvedTableWrap}><table><thead><tr><th>Sale ID</th><th>Client</th><th>Rep Name</th><th>System Type</th><th>Submitted</th><th>Total OFP</th><th>Approved OFP</th><th>Original Estimate</th><th>Approved Comms</th><th>Comms Difference</th><th>Accurate</th><th>Status</th><th>Management Action</th><th>Notes</th></tr></thead><tbody>{visibleApprovedRecords.map(({ sale, pricing, originalEstimate, managementApprovedComms, commsDifference, accurate, status }) => <tr key={sale.saleId}><td><b>{sale.saleId}</b></td><td>{sale.clientName}</td><td>{sale.repName}</td><td>{sale.systemType}</td><td>{displayDate.format(new Date(`${sale.submittedDate}T12:00:00+11:00`))}</td><td>{money.format(sale.totalOfp)}</td><td>{money.format(pricing.commissionSalePrice)}</td><td>{money.format(originalEstimate)}</td><td>{money.format(managementApprovedComms)}</td><td className={commsDifference > 0 ? styles.negativeVariance : commsDifference < 0 ? styles.positiveVariance : ""}>{commsDifference > 0 ? "+" : ""}{money.format(commsDifference)}</td><td>{accurate === null ? "Pending" : money.format(accurate)}</td><td><span className={`${styles.commsStatus} ${styles[`status${status.replaceAll(" ", "")}`]}`}>{status}</span></td><td><select className={styles.statusAction} value="" aria-label={`Update ${sale.saleId} payment status`} onChange={(event) => updateApprovedStatus(sale.saleId, status, event.target.value as ApprovedCommsStatus)}><option value="">Action</option><option value="Non-Payable">Mark Non-Payable</option><option value="Ready for Payment" disabled={status !== "Accurate"}>Ready for Payment</option><option value="Paid" disabled={status !== "Ready for Payment"}>Mark Paid</option></select></td><td><details className={styles.approvedNote}><summary>View note</summary><p>{sale.notes}</p></details></td></tr>)}{!visibleApprovedRecords.length && <tr><td colSpan={14} className={styles.approvedEmpty}>No approved comms match the selected filters.</td></tr>}</tbody></table></div>
          </section>
          <aside className={styles.safety}><strong>Management-controlled gate</strong><span>The system never approves Comms. It calculates Estimated Comms only after manual approval and changes eligible records to Accurate only after the whole month passes the balance and unresolved-sales checks.</span></aside>
        </>}
      </div>
    </section>
    {pendingChange && <ConfirmCommsChange change={pendingChange.change} onCancel={() => setPendingChange(undefined)} onConfirm={confirmChange} />}
  </main>;
}
