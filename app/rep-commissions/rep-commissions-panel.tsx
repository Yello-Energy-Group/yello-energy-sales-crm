"use client";

import { crmDateFormatter } from "@/lib/crm-date.mjs";
import { CrmScrollArea } from "@/components/crm-scroll-area";
import { RegisterPeriodSelects } from "@/components/register-period-selects";
import { fitsRegisterPeriod, registerMonths } from "@/lib/register-period";
import { useState } from "react";
import Link from "@/components/review-link";
import { getSydneyMonthCycle } from "@/lib/month-cycle.mjs";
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
const monthLabel = crmDateFormatter({ month: "short", year: "numeric", timeZone: "Australia/Sydney" });
const dateLabel = crmDateFormatter({ day: "2-digit", month: "short", year: "numeric", timeZone: "Australia/Sydney" });

const recordedCommsRows: (RepCommsRow & { rep: string })[] = [];

function wonInMonth(deal: Deal, month: string, year: string) {
  return Boolean(deal.wonAt && Number.isFinite(Date.parse(deal.wonAt)) && fitsRegisterPeriod(deal.wonAt, month, year));
}

function wonDealEstimates(rep: string, deals: readonly Deal[], month: string, year: string) {
  return deals.filter(deal => deal.rep === rep && deal.stage === "Sale Won" &&
    wonInMonth(deal, month, year) && Number.isFinite(deal.comms) && deal.comms > 0);
}

export function getRepClosedComms(rep: string, deals: readonly Deal[], now: number) {
  const [year, month] = getSydneyMonthCycle(new Date(now)).month.split('-');
  const confirmed = new Map(recordedCommsRows.filter(row => row.rep === rep).flatMap(row =>
    row.dealId && (row.status === "Accurate" || row.status === "Paid") &&
      typeof row.accurateComms === "number" && Number.isFinite(row.accurateComms)
      ? [[row.dealId, row.accurateComms] as const] : []));
  let earnedThisMonth: number | undefined;
  const estimates = wonDealEstimates(rep, deals, month, year);
  const estimatedThisMonth = estimates.length ? estimates.reduce((sum, deal) => sum + deal.comms, 0) : undefined;
  let earnedOverall: number | undefined;
  for (const deal of deals) {
    if (deal.rep !== rep || deal.stage !== "Sale Won") continue;
    const earned = confirmed.get(deal.id);
    if (earned !== undefined) earnedOverall = (earnedOverall ?? 0) + earned;
    if (!wonInMonth(deal, month, year)) continue;
    if (earned !== undefined) earnedThisMonth = (earnedThisMonth ?? 0) + earned;
  }
  return { earnedThisMonth, estimatedThisMonth, earnedOverall };
}

function getRepComms(currentRep: string, month: string, year: string) {
  const visibleRows = recordedCommsRows.filter(row => row.rep === currentRep && fitsRegisterPeriod(row.submittedDate, month, year));
  const estimated = visibleRows.reduce((sum, row) => sum + row.originalEstimate, 0);
  const accurate = visibleRows.reduce((sum, row) => sum + (row.accurateComms ?? 0), 0);
  const pending = visibleRows.reduce((sum, row) => row.status === "Paid" || row.status === "Non-Payable" ? sum : sum + (row.accurateComms ?? row.originalEstimate), 0);
  const paid = visibleRows.reduce((sum, row) => row.status === "Paid" ? sum + (row.accurateComms ?? 0) : sum, 0);
  return { visibleRows, estimated, accurate, pending, paid };
}

export function RepCommissionsPanel({currentRep, deals = []}: {currentRep:string; deals?: readonly Deal[]}) {
  const [activeTab, setActiveTab] = useState<RepTab>("comms");
  const defaultFilters = { month: currentCycle.month.slice(5), year: currentCycle.month.slice(0, 4), search: "" };
  const [draft, setDraft] = useState(defaultFilters);
  const [filters, setFilters] = useState(defaultFilters);
  const { month, year } = filters;
  const { visibleRows, estimated, accurate, pending, paid } = getRepComms(currentRep, month, year);
  const term = filters.search.trim().toLowerCase();
  const matchingRows = visibleRows.filter(row => !term || [row.saleId, row.client, row.systemType, row.status].some(value => value.toLowerCase().includes(term)));
  const dealEstimates = wonDealEstimates(currentRep, deals, month, year);
  const matchingEstimates = dealEstimates.filter(deal => !term || [deal.id, deal.client, deal.system, deal.stage].some(value => value.toLowerCase().includes(term)));
  const periodLabel = month && year ? monthLabel.format(new Date(year + "-" + month + "-15T12:00:00Z")) : month ? (registerMonths.find(option => option.value === month)?.label ?? month) + " · All years" : year || "All periods";

  return <div className={`${base.app} ${styles.commsWorkspace}`} data-comms-rep="" style={{display:"block",minHeight:0}}>
      <header className={base.topbar}><div><span>REP VIEW</span><strong>My Comms</strong></div><div className={base.period}><span>CURRENT COMMS CYCLE</span><strong>{periodLabel}</strong></div></header>
      <nav className={base.tabs} aria-label="Rep Comms workspace">
        <button type="button" aria-pressed={activeTab === "comms"} className={activeTab === "comms" ? base.activeTab : ""} onClick={() => setActiveTab("comms")}>My Comms</button>
        <button type="button" aria-pressed={activeTab === "rules"} className={activeTab === "rules" ? base.activeTab : ""} onClick={() => setActiveTab("rules")}>My Rules</button>
      </nav>
      <div className={base.content}>
        {activeTab === "comms" && <>
          <section data-crm-hero className={`crm-workspace-hero ${styles.commsHero}`}>
            <div><span>MY COMMS · {currentRep.toUpperCase()}</span><h1>Know What You Have Earned.</h1><p>Your original estimate stays visible. Accurate Comms appears after management completes the month and every sale is resolved.</p></div>
          </section>
          <section className={styles.commsNumbers} aria-label="My Comms totals">
            <article><span>Original Estimated Comms</span><strong>{money.format(estimated)}</strong><small>Locked from submitted sales</small></article>
            <article><span>Accurate Comms</span><strong>{money.format(accurate)}</strong><small>{accurate ? "Month-end confirmed" : "Pending month close"}</small></article>
            <article><span>Pending Comms</span><strong>{money.format(pending)}</strong><small>Working unpaid amount</small></article>
            <article><span>Paid Comms</span><strong>{money.format(paid)}</strong><small>Confirmed payment records only</small></article>
          </section>
          <section className={styles.register}>
            <header><div><span>{periodLabel.toUpperCase()}</span><h2>My Comms Sales</h2></div><p>Only your records are shown. Management pricing, GP and team Comms remain private.</p></header>
            <form className={styles.commsFilters} onSubmit={event => { event.preventDefault(); setFilters(draft); }}>
              <label><span>Search</span><input type="search" value={draft.search} placeholder="Sale ID, client, system or status" onChange={event => setDraft({ ...draft, search: event.target.value })} /></label>
              <RegisterPeriodSelects month={draft.month} year={draft.year} onMonth={month => setDraft({ ...draft, month })} onYear={year => setDraft({ ...draft, year })} dates={[...recordedCommsRows.filter(row => row.rep === currentRep).map(row => row.submittedDate), ...deals.filter(deal => deal.rep === currentRep).map(deal => deal.wonAt)]} />
              <button type="submit">Submit</button>
              <button type="button" onClick={() => { setDraft(defaultFilters); setFilters(defaultFilters); }}>Clear</button>
            </form>
            <CrmScrollArea className={styles.tableWrap} aria-label="My Comms register"><table className="crm-front-register"><thead><tr><th>Sale ID</th><th>Client Name</th><th>System Type</th><th>Submitted</th><th>Original Estimate</th><th>Accurate Comms</th><th>Status</th></tr></thead><tbody>{matchingRows.map((row) => <tr key={row.saleId}><td><b>{row.saleId}</b></td><td>{row.client}</td><td>{row.systemType}</td><td>{dateLabel.format(new Date(`${row.submittedDate}T12:00:00+11:00`))}</td><td>{money.format(row.originalEstimate)}</td><td>{row.accurateComms === null ? "Pending" : money.format(row.accurateComms)}</td><td><span className={styles.status}>{row.status}</span></td></tr>)}{!matchingRows.length && <tr><td colSpan={7} className={styles.empty}>No Comms records match the selected filters.</td></tr>}</tbody></table></CrmScrollArea>
          </section>
          {dealEstimates.length > 0 && <section className={styles.register}>
            <header><div><h2>Won Deal Estimates</h2></div><p>Estimates from the deals included in your dashboard total.</p></header>
            <CrmScrollArea className={styles.tableWrap} aria-label="Won deal estimates">
              <table className="crm-front-register"><thead><tr><th scope="col">Deal</th><th scope="col">Client Name</th><th scope="col">System Type</th><th scope="col">Won</th><th scope="col">Estimated Comms</th></tr></thead>
                <tbody>{matchingEstimates.map(deal => <tr key={deal.id}>
                  <td><Link href={"/deals?" + new URLSearchParams({ rep: currentRep, dealId: deal.id })}>{deal.id}</Link></td>
                  <td>{deal.client}</td><td>{deal.system}</td><td>{dateLabel.format(new Date(deal.wonAt!))}</td><td>{money.format(deal.comms)}</td>
                </tr>)}{!matchingEstimates.length && <tr><td colSpan={5} className={styles.empty}>No won deals match the search.</td></tr>}</tbody>
              </table>
            </CrmScrollArea>
          </section>}
        </>}
        {activeTab === "rules" && <>
          <section data-crm-hero className={`crm-workspace-hero ${styles.rulesHero}`}><h1>My Comms Rules</h1></section>
          <section className={styles.rulePanel} aria-labelledby="general-comms-rules">
            <h2 id="general-comms-rules">General Comms Rules</h2>
            <div className={styles.ruleGrid}>
              <article><h3>Commissionable amount</h3><p>Comms is based on the eligible part of the customer’s actual out-of-pocket sale price (OFP). STC and PRC rebates, system add-ons and EV chargers are excluded.</p></article>
              <article><h3>Targets and exclusions</h3><p>Eligible orders count towards the monthly target before any Comms exclusions. Your assigned plan sets the rates and any exclusions that apply to you.</p></article>
              <article><h3>Month-end confirmation</h3><p>Your original estimate stays visible. Comms is confirmed after management reviews the month and resolves outstanding sales.</p></article>
              <article><h3>Payment in the third month</h3><p>Count the sale month as month one. Comms earned in January is paid in March, and February Comms is paid in April.</p></article>
            </div>
          </section>
          {currentRep === "Jack" && <section className={styles.rulePanel} aria-labelledby="jack-comms-rules">
            <h2 id="jack-comms-rules">Jack’s Comms · Salary Plan</h2>
            <div className={styles.ruleGrid}>
              <article><h3>4% below target · 5% at or above target</h3><p>The same rates apply to PV-only, battery-only and combo sales.</p></article>
              <article><h3>Two lowest-value sales excluded per month</h3><p>At month-end, the two lowest-value eligible sales are excluded from Comms. If fewer than two sales qualify, all are excluded. They still count towards Jack’s monthly target.</p></article>
            </div>
          </section>}
        </>}
      </div>
  </div>;
}
