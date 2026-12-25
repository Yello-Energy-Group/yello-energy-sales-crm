"use client";

import { useState } from "react";
import type { Deal } from "@/lib/preview-deals";
import styles from "./rep-overview.module.css";

export type ApprovedMonthlyFigures = {
  month: string;
  salesTarget?: number;
  gpTarget?: number;
  actualGp?: number;
};

const money = new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD", maximumFractionDigits: 0 });
const compactMoney = new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD", notation: "compact", maximumFractionDigits: 1 });
const monthKey = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", timeZone: "Australia/Sydney" });
const fullMonth = new Intl.DateTimeFormat("en-AU", { year: "numeric", month: "long", timeZone: "UTC" });
const shortMonth = new Intl.DateTimeFormat("en-AU", { month: "short", timeZone: "UTC" });

function periodKey(date: Date) {
  const parts = monthKey.formatToParts(date);
  return parts.find(part => part.type === "year")!.value + "-" + parts.find(part => part.type === "month")!.value;
}

function TargetCard({ label, actual, target, source }: { label: string; actual?: number; target?: number; source: string }) {
  const goal = target !== undefined && target > 0 ? target : undefined;
  const difference = goal !== undefined && actual !== undefined ? actual - goal : undefined;
  return <article className={styles.targetCard}>
    <h3>{label}</h3>
    <strong>{actual === undefined ? "—" : money.format(actual)}</strong>
    <p>{actual === undefined ? "Actual GP awaiting Accounting" : source}</p>
    <div className={styles.targetBottom}>
      <span>Target <b>{goal === undefined ? "Awaiting Accounting" : money.format(goal)}</b></span>
      {difference !== undefined && goal !== undefined && actual !== undefined && <>
        <progress aria-label={label + " target progress"} max={goal} value={Math.max(0, Math.min(actual, goal))} />
        <small>{difference < 0 ? money.format(-difference) + " remaining" : difference === 0 ? "Target met" : money.format(difference) + " above target"}</small>
      </>}
    </div>
  </article>;
}

export function RepPerformance({ deals, now, figures = [] }: {
  deals: readonly Deal[];
  now: number;
  figures?: readonly ApprovedMonthlyFigures[];
}) {
  const [scale, setScale] = useState<"month" | "year">("month");
  const [yearChoice, setYearChoice] = useState<number>();
  const [selectedPeriod, setSelectedPeriod] = useState<string>();
  const current = periodKey(new Date(now));
  const currentYear = Number(current.slice(0, 4));
  const sales = new Map<string, number>();
  for (const deal of deals) {
    if (deal.stage !== "Sale Won" || !deal.wonAt || !Number.isFinite(Date.parse(deal.wonAt)) || !Number.isFinite(deal.value)) continue;
    const key = periodKey(new Date(deal.wonAt));
    if (key <= current) sales.set(key, (sales.get(key) ?? 0) + deal.value);
  }
  const approved = new Map(figures.map(item => [item.month, item]));
  const years = [...new Set([
    ...Array.from({ length: 5 }, (_, index) => currentYear - index),
    ...[...sales.keys(), ...approved.keys()].map(key => Number(key.slice(0, 4))),
  ])].sort((a, b) => a - b);
  const selectedYear = yearChoice ?? currentYear;
  const monthly = (year: number) => Array.from({ length: 12 }, (_, index) => {
    const key = `${year}-${String(index + 1).padStart(2, "0")}`;
    return { key, label: shortMonth.format(new Date(`${key}-01T00:00:00Z`)), sales: sales.get(key) ?? 0, target: approved.get(key)?.salesTarget, future: key > current };
  });
  const periods = scale === "month" ? monthly(selectedYear) : years.map(year => {
    const months = monthly(year).filter(item => !item.future);
    return {
      key: String(year),
      label: String(year),
      sales: months.reduce((sum, item) => sum + item.sales, 0),
      target: months.length && months.every(item => item.target !== undefined)
        ? months.reduce((sum, item) => sum + (item.target ?? 0), 0) : undefined,
      future: year > currentYear,
    };
  });
  const highest = Math.max(1, ...periods.map(item => Math.max(item.sales, item.target ?? 0)));
  const selected = periods.find(item => item.key === selectedPeriod && !item.future) ?? periods.filter(item => !item.future).at(-1);
  const monthlyFigures = approved.get(current);

  return <>
    <section className={styles.section} aria-labelledby="dashboard-target-heading">
      <header className={styles.sectionHeader}><h2 id="dashboard-target-heading">Current Month Targets</h2><span>{fullMonth.format(new Date(`${current}-01T00:00:00Z`))}</span></header>
      <div className={styles.targetGrid}>
        <TargetCard label="Sales" actual={sales.get(current) ?? 0} target={monthlyFigures?.salesTarget} source="Won sales recorded in CRM" />
        <TargetCard label="Gross Profit (GP)" actual={monthlyFigures?.actualGp} target={monthlyFigures?.gpTarget} source="Approved actual from Accounting CRM" />
      </div>
    </section>
    <section className={styles.chartPanel} aria-labelledby="dashboard-sales-history">
      <header className={styles.sectionHeader}>
        <div><h2 id="dashboard-sales-history">Sales Performance</h2><p>Won sales and target progress over time.</p></div>
        <div className={styles.periodControls}>
          <div className={styles.segmented} role="group" aria-label="Sales performance period">
            <button type="button" aria-pressed={scale === "month"} onClick={() => setScale("month")}>Months</button>
            <button type="button" aria-pressed={scale === "year"} onClick={() => setScale("year")}>Years</button>
          </div>
          {scale === "month" && <select aria-label="Sales year" value={selectedYear} onChange={event => setYearChoice(Number(event.target.value))}>{years.map(year => <option key={year}>{year}</option>)}</select>}
        </div>
      </header>
      <div className={styles.legend}><span>Won sales</span><span>Accounting target</span></div>
      <div className={styles.chartScroll}>
        <ol className={styles.chart} aria-label={scale === "month" ? "Monthly sales" : "Yearly sales"} style={{ gridTemplateColumns: `repeat(${periods.length}, minmax(44px, 1fr))` }}>
          {periods.map(item => <li key={item.key}>
            <button type="button" disabled={item.future} aria-pressed={selected?.key === item.key} onClick={() => setSelectedPeriod(item.key)}
              aria-label={`${item.label}: ${item.future ? "future period" : money.format(item.sales) + " recorded sales"}`}>
              <span className={styles.barTrack} aria-hidden="true">
                <i className={styles.actualBar} style={{ height: (item.sales / highest * 100) + "%" }} />
                {item.target !== undefined && <i className={styles.targetBar} style={{ height: (item.target / highest * 100) + "%" }} />}
              </span>
              <span>{item.label}</span>
            </button>
          </li>)}
        </ol>
      </div>
      {selected && <div className={styles.periodResult} aria-live="polite">
        <strong>{scale === "month" ? fullMonth.format(new Date(`${selected.key}-01T00:00:00Z`)) : selected.label}</strong>
        <span>Won sales <b>{compactMoney.format(selected.sales)}</b></span>
        <span>{selected.target === undefined ? "Target awaiting Accounting" : <>Target <b>{money.format(selected.target)}</b></>}</span>
        {selected.target !== undefined && <span>{selected.sales >= selected.target ? "Target met" : money.format(selected.target - selected.sales) + " below target"}</span>}
      </div>}
    </section>
  </>;
}
