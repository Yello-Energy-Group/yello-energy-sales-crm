"use client";

import { useState } from "react";
import type { Deal } from "@/lib/preview-deals";
import { sampleMonth } from "./rep-dashboard-demo";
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
        <small className={styles.targetStatus} data-met={difference >= 0}><b>{Math.round(actual / goal * 100)}% of target</b><span>{difference < 0 ? money.format(-difference) + " remaining" : difference === 0 ? "Target met" : money.format(difference) + " above target"}</span></small>
      </>}
    </div>
  </article>;
}

export function RepPerformance({ deals, now, figures = [], demo }: {
  deals: readonly Deal[];
  now: number;
  figures?: readonly ApprovedMonthlyFigures[];
  demo: boolean;
}) {
  const [scale, setScale] = useState<"month" | "year">("month");
  const [overallView, setOverallView] = useState<"gp" | "sales">("sales");
  const [yearChoice, setYearChoice] = useState<number>();
  const [selectedPeriod, setSelectedPeriod] = useState<string>();
  const current = periodKey(new Date(now));
  const currentYear = Number(current.slice(0, 4));
  const sales = new Map<string, number>();
  let wonCount = 0;
  let wonValue = 0;
  for (const deal of deals) {
    if (deal.stage !== "Sale Won") continue;
    wonCount++;
    if (!Number.isFinite(deal.value)) continue;
    wonValue += deal.value;
    if (!deal.wonAt || !Number.isFinite(Date.parse(deal.wonAt))) continue;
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
    const sample = demo && key <= current ? sampleMonth(key, current) : undefined;
    return { key, label: shortMonth.format(new Date(`${key}-01T00:00:00Z`)), sales: sample?.sales ?? sales.get(key) ?? 0, target: sample?.salesTarget ?? approved.get(key)?.salesTarget, future: key > current };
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
  const example = demo ? sampleMonth(current, current) : undefined;
  const monthlyFigures = example ?? approved.get(current);
  const gpValues = [...approved.values()].filter(item => item.month <= current)
    .flatMap(item => typeof item.actualGp === "number" && Number.isFinite(item.actualGp) ? [item.actualGp] : []);
  let overallGp = gpValues.length ? gpValues.reduce((sum, gp) => sum + gp, 0) : undefined;
  if (demo) {
    overallGp = 0;
    for (const year of years) {
      for (const month of monthly(year).filter(item => !item.future)) {
        const sample = sampleMonth(month.key, current);
        wonCount += sample.won;
        wonValue += sample.sales;
        overallGp += sample.actualGp;
      }
    }
  }

  return <>
    <section className={styles.section} aria-labelledby="dashboard-target-heading">
      <header className={styles.sectionHeader}><h2 id="dashboard-target-heading">Current Month Targets</h2><span>{fullMonth.format(new Date(`${current}-01T00:00:00Z`))}</span></header>
      <div className={styles.targetGrid}>
        <TargetCard label="Sales" actual={example?.sales ?? sales.get(current) ?? 0} target={monthlyFigures?.salesTarget} source={demo ? "Sample won sales" : "Won sales recorded in CRM"} />
        <TargetCard label="Gross Profit (GP)" actual={monthlyFigures?.actualGp} target={monthlyFigures?.gpTarget} source={demo ? "Sample gross profit" : "Approved actual from Accounting CRM"} />
      </div>
    </section>
    <section className={styles.section} aria-labelledby="dashboard-overall">
      <header className={styles.sectionHeader}>
        <h2 id="dashboard-overall">Overall Performance</h2>
        <div className={`${styles.periodControls} ${styles.segmented}`} role="group" aria-label="Overall performance metric">
          <button type="button" aria-pressed={overallView === "gp"} onClick={() => setOverallView("gp")}>Overall GP Achieved</button>
          <button type="button" aria-pressed={overallView === "sales"} onClick={() => setOverallView("sales")}>Sales Closed</button>
        </div>
      </header>
      <div className={styles.overallMetrics} aria-live="polite">
        {overallView === "gp" ? <>
          <div><span>{demo ? "Sample GP achieved" : "Approved GP achieved"}</span><strong>{overallGp === undefined ? "—" : money.format(overallGp)}</strong></div>
          <p>{overallGp === undefined ? "Awaiting approved GP from Accounting CRM." : demo ? "Sum of the sample reporting periods." : "Sum of GP for the reporting periods approved by Accounting."}</p>
        </> : <>
          <div><span>Deals won</span><strong>{wonCount.toLocaleString("en-AU")}</strong></div>
          <div><span>Total won sales value</span><strong>{money.format(wonValue)}</strong></div>
        </>}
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
      <div className={styles.legend}><span>Won sales</span><span>{demo ? "Sample target" : "Accounting target"}</span></div>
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
