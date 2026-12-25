"use client";

import { useState } from "react";
import { addCalendarMonths, getSydneyMonthCycle } from "@/lib/month-cycle.mjs";
import type { Deal } from "@/lib/preview-deals";
import base from "../commissions/commissions.module.css";
import styles from "./rep-commissions.module.css";

type RepTab = "comms" | "rules";
type RepCommsRow = {
  saleId: string;
  dealId?: string;
  client: string;
  systemType: string;
  submittedDate: string;
  month: string;
  originalEstimate: number;
  accurateComms: number | null;
  status: "Awaiting Approval" | "Estimated" | "Accurate" | "Non-Payable" | "Paid";
};

const currentCycle = getSydneyMonthCycle();
const money = new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD", maximumFractionDigits: 0 });
const monthLabel = new Intl.DateTimeFormat("en-AU", { month: "long", year: "numeric", timeZone: "Australia/Sydney" });
const shortMonthLabel = new Intl.DateTimeFormat("en-AU", { month: "short", year: "numeric", timeZone: "Australia/Sydney" });
const dateLabel = new Intl.DateTimeFormat("en-AU", { day: "2-digit", month: "short", year: "numeric", timeZone: "Australia/Sydney" });

const previewRows: RepCommsRow[] = [
  { saleId: "YEG-001214", dealId: "DEAL-001214", client: "Aarav Sharma", systemType: "PV + Battery", submittedDate: currentCycle.start, month: currentCycle.month, originalEstimate: 752, accurateComms: null, status: "Awaiting Approval" },
  { saleId: "YEG-001265", client: "Sofia Taylor", systemType: "PV Only", submittedDate: `${currentCycle.month}-12`, month: currentCycle.month, originalEstimate: 488, accurateComms: null, status: "Estimated" },
];

function repCommsRows(rep: string) {
  return rep === "Jack" ? previewRows : [];
}

export function getRepClosedComms(rep: string, deals: readonly Deal[], now: number) {
  const month = getSydneyMonthCycle(new Date(now)).month;
  const confirmed = new Map(repCommsRows(rep).flatMap(row =>
    row.dealId && (row.status === "Accurate" || row.status === "Paid") &&
      typeof row.accurateComms === "number" && Number.isFinite(row.accurateComms)
      ? [[row.dealId, row.accurateComms] as const] : []));
  let earnedThisMonth: number | undefined;
  let estimatedThisMonth: number | undefined;
  let earnedOverall: number | undefined;
  for (const deal of deals) {
    if (deal.rep !== rep || deal.stage !== "Sale Won") continue;
    const earned = confirmed.get(deal.id);
    if (earned !== undefined) earnedOverall = (earnedOverall ?? 0) + earned;
    if (!deal.wonAt || !Number.isFinite(Date.parse(deal.wonAt)) || getSydneyMonthCycle(new Date(deal.wonAt)).month !== month) continue;
    if (earned !== undefined) earnedThisMonth = (earnedThisMonth ?? 0) + earned;
    if (Number.isFinite(deal.comms) && deal.comms > 0) estimatedThisMonth = (estimatedThisMonth ?? 0) + deal.comms;
  }
  return { earnedThisMonth, estimatedThisMonth, earnedOverall };
}

function getRepComms(currentRep: string, month = currentCycle.month) {
  const visibleRows = repCommsRows(currentRep).filter(row => row.month === month);
  const estimated = visibleRows.reduce((sum, row) => sum + row.originalEstimate, 0);
  const accurate = visibleRows.reduce((sum, row) => sum + (row.accurateComms ?? 0), 0);
  const pending = visibleRows.reduce((sum, row) => row.status === "Paid" || row.status === "Non-Payable" ? sum : sum + (row.accurateComms ?? row.originalEstimate), 0);
  const paid = visibleRows.reduce((sum, row) => row.status === "Paid" ? sum + (row.accurateComms ?? 0) : sum, 0);
  return { visibleRows, estimated, accurate, pending, paid };
}

export function RepCommissionsPanel({currentRep}: {currentRep:string}) {
  const [activeTab, setActiveTab] = useState<RepTab>("comms");
  const defaultFilters = { month: currentCycle.month, search: "" };
  const [draft, setDraft] = useState(defaultFilters);
  const [filters, setFilters] = useState(defaultFilters);
  const selectedMonth = filters.month;
  const { visibleRows, estimated, accurate, pending, paid } = getRepComms(currentRep, selectedMonth);
  const term = filters.search.trim().toLowerCase();
  const matchingRows = visibleRows.filter(row => !term || [row.saleId, row.client, row.systemType, row.status].some(value => value.toLowerCase().includes(term)));
  const selectedMonthDate = new Date(`${selectedMonth}-01T12:00:00+11:00`);
  const payMonth = addCalendarMonths(selectedMonth, 2);
  const payMonthDate = new Date(`${payMonth}-01T12:00:00+11:00`);

  return <div className={`${base.app} ${styles.commsWorkspace}`} data-comms-rep="" style={{display:"block",minHeight:0}}>
      <header className={base.topbar}><div><span>REP VIEW</span><strong>My Comms</strong></div><div className={base.period}><span>CURRENT COMMS CYCLE</span><strong>{monthLabel.format(selectedMonthDate)}</strong></div></header>
      <nav className={base.tabs} aria-label="Rep Comms workspace">
        <button type="button" aria-pressed={activeTab === "comms"} className={activeTab === "comms" ? base.activeTab : ""} onClick={() => setActiveTab("comms")}>My Comms</button>
        <button type="button" aria-pressed={activeTab === "rules"} className={activeTab === "rules" ? base.activeTab : ""} onClick={() => setActiveTab("rules")}>My Rules</button>
      </nav>
      <div className={base.content}>
        {activeTab === "comms" && <>
          <section className={styles.commsHero}>
            <div><span>MY COMMS · {currentRep.toUpperCase()}</span><h1>Know What You Have Earned.</h1><p>Your original estimate stays visible. Accurate Comms appears after management completes the month and every sale is resolved.</p></div>
          </section>
          <section className={styles.commsNumbers} aria-label="My Comms totals">
            <article><span>Original Estimated Comms</span><strong>{money.format(estimated)}</strong><small>Locked from submitted sales</small></article>
            <article className={styles.accurateCard}><span>Accurate Comms</span><strong>{money.format(accurate)}</strong><small>{accurate ? "Month-end confirmed" : "Pending month close"}</small></article>
            <article className={styles.pendingCard}><span>Pending Comms</span><strong>{money.format(pending)}</strong><small>Working unpaid amount</small></article>
            <article className={styles.paidCard}><span>Paid Comms</span><strong>{money.format(paid)}</strong><small>Confirmed payment records only</small></article>
            <article className={styles.payPeriodCard}><span>This Month Pay Period</span><strong>{shortMonthLabel.format(payMonthDate)}</strong><small title="Exact payroll date to be confirmed">Payroll date unconfirmed</small></article>
          </section>
          <section className={styles.register}>
            <header><div><span>{monthLabel.format(selectedMonthDate).toUpperCase()}</span><h2>My Comms Sales</h2></div><p>Only your records are shown. Management pricing, GP and team Comms remain private.</p></header>
            <form className={styles.commsFilters} onSubmit={event => { event.preventDefault(); setFilters(draft); }}>
              <label><span>Search</span><input type="search" value={draft.search} placeholder="Sale ID, client, system or status" onChange={event => setDraft({ ...draft, search: event.target.value })} /></label>
              <label><span>Comms Month</span><input type="month" required value={draft.month} onChange={event => setDraft({ ...draft, month: event.target.value })} /></label>
              <button type="submit">Submit</button>
              <button type="button" onClick={() => { setDraft(defaultFilters); setFilters(defaultFilters); }}>Clear</button>
            </form>
            <div className={styles.tableWrap}><table><thead><tr><th>Sale ID</th><th>Client</th><th>System Type</th><th>Submitted</th><th>Original Estimate</th><th>Accurate Comms</th><th>Status</th></tr></thead><tbody>{matchingRows.map((row) => <tr key={row.saleId}><td><b>{row.saleId}</b></td><td>{row.client}</td><td>{row.systemType}</td><td>{dateLabel.format(new Date(`${row.submittedDate}T12:00:00+11:00`))}</td><td>{money.format(row.originalEstimate)}</td><td>{row.accurateComms === null ? "Pending" : money.format(row.accurateComms)}</td><td><span className={styles.status}>{row.status}</span></td></tr>)}{!matchingRows.length && <tr><td colSpan={7} className={styles.empty}>No Comms records match the selected filters.</td></tr>}</tbody></table></div>
          </section>
        </>}
        {activeTab === "rules" && <>
          <section className={styles.rulesHero}><span>MY COMMS RULES</span><h1>Salary Comms · 4% to 5%</h1><p>Only the rules assigned to {currentRep} are shown here.</p></section>
          <section className={styles.ruleGrid}>
            <article><span>Standard Rate</span><strong>4%</strong><p>Applied to the approved eligible Comms base before the monthly target is confirmed.</p></article>
            <article><span>Target Rate</span><strong>5%</strong><p>Applied under the approved monthly-target rule once the target outcome is confirmed.</p></article>
            <article><span>Payment Cycle</span><strong>Second Month</strong><p>Sales from one month are scheduled for the pay cycle two calendar months later.</p></article>
            <article><span>Weekly Rule</span><strong>Lowest Eligible Sale</strong><p>One lowest-Comms eligible sale per applicable week is Non-Payable at month-end.</p></article>
            <article><span>Excluded</span><strong>Add-ons + EV</strong><p>System Add-ons and EV Charger value do not earn Comms.</p></article>
            <article><span>Final Result</span><strong>Accurate</strong><p>Accurate Comms appears only after the month is balanced and unresolved reviews are cleared.</p></article>
          </section>
          <aside className={base.safety}><strong>Your privacy</strong><span>You can see your own Comms and applicable rules only. Management GP, protected prices, other reps and approval calculations are not available in this view.</span></aside>
        </>}
      </div>
  </div>;
}
