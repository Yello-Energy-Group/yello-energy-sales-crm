"use client";

import { crmDateFormatter } from "@/lib/crm-date.mjs";
import { useState } from "react";
import { CrmScrollArea } from "@/components/crm-scroll-area";
import { registerMonths, registerYears, sydneyRecordDate } from "@/lib/register-period";
import { emptyLeadFunnel, type LeadFunnelCounts, type RepLeadFunnel } from "@/lib/leads/rep-lead-funnel";
import styles from "./rep-overview.module.css";

const percent = new Intl.NumberFormat("en-AU", { style: "percent", maximumFractionDigits: 1 });
const number = new Intl.NumberFormat("en-AU", { maximumFractionDigits: 1 });
const monthName = crmDateFormatter({ month: "short", year: "numeric", timeZone: "UTC" });
const series = [
  { key: "given", label: "Leads Given" },
  { key: "qualified", label: "Qualified" },
  { key: "sold", label: "Sold" },
] as const;

const volumeRows = [
  { key: "given", label: "Total Leads Given" },
  { key: "written", label: "Total Leads Written" },
  { key: "qualified", label: "Total Qualified" },
  { key: "rejected", label: "Total Rejected" },
  { key: "sold", label: "Total Sold" },
] as const;

const conversionRows = [
  { label: "Lead Acquisition Rate", numerator: "qualified", denominator: "given", summary: "Qualified ÷ eligible leads" },
  { label: "Deal to Sold Rate", numerator: "sold", denominator: "qualified", summary: "Sold ÷ qualified leads" },
  { label: "Overall Conversion", numerator: "sold", denominator: "given", summary: "Sold ÷ eligible leads" },
] as const;

function conversion(counts: LeadFunnelCounts, numerator: "qualified" | "sold", denominator: "given" | "qualified") {
  const total = denominator === "given" ? counts.given - counts.rejected : counts.qualified;
  return total > 0 ? counts[numerator] / total : undefined;
}

function leadsPerSale(counts: LeadFunnelCounts) {
  return counts.sold ? number.format((counts.given - counts.rejected) / counts.sold) : "—";
}

export function RepLeadFunnelPanel({ funnel, now }: { funnel: RepLeadFunnel; now: number }) {
  const current = sydneyRecordDate(new Date(now).toISOString()).slice(0, 7);
  const [yearChoice, setYearChoice] = useState<string>();
  const [monthChoice, setMonthChoice] = useState<string>();
  const year = yearChoice ?? current.slice(0, 4);
  const years = registerYears([...funnel.months.keys()].map(key => key + "-01"), new Date(now))
    .filter(option => option <= current.slice(0, 4));
  const periods = registerMonths.map(({ value, label }) => {
    const key = year + "-" + value;
    return { key, label, counts: funnel.months.get(key) ?? emptyLeadFunnel };
  });
  const month = monthChoice?.startsWith(year + "-") ? monthChoice : year === current.slice(0, 4) ? current : year + "-12";
  const selected = funnel.months.get(month) ?? emptyLeadFunnel;
  const selectedLabel = monthName.format(new Date(month + "-01T00:00:00Z"));
  const highest = Math.max(1, ...periods.map(({ counts }) => counts.given));

  return <section className={styles.section} aria-labelledby="rep-lead-funnel-heading">
    <header className={styles.sectionHeader}>
      <div><h2 id="rep-lead-funnel-heading">Lead & Sales Conversion</h2>
        <p>Leads grouped by the month first assigned to you. Later qualifications and sales stay with that group.</p>
      </div>
      <label className={styles.periodControls}>Year <select value={year} onChange={event => setYearChoice(event.target.value)}>
        {years.map(option => <option key={option}>{option}</option>)}
      </select></label>
    </header>
    <div className={styles.leadChartPanel}>
      <div className={`${styles.legend} ${styles.leadLegend}`}>{series.map(({ key, label }) => <span key={key} data-series={key}>{label}</span>)}</div>
      <div className={styles.chartScroll}>
        <ol className={`${styles.chart} ${styles.leadChart}`} aria-label="Monthly leads given, qualified and sold">
          {periods.map(period => <li key={period.key}>
            <button type="button" disabled={period.key > current} aria-pressed={period.key === month} onClick={() => setMonthChoice(period.key)}
              aria-label={`${period.label}, ${period.counts.given} leads given, ${period.counts.qualified} qualified, ${period.counts.sold} sold`}>
              <span className={styles.barTrack} aria-hidden="true">{series.map(({ key }) =>
                <i key={key} data-series={key} style={{ height: (100 * period.counts[key] / highest) + "%" }} />,
              )}</span>
              <span>{period.label.slice(0, 3)}</span>
            </button>
          </li>)}
        </ol>
      </div>
    </div>
    <div className={styles.leadFunnelDetail} aria-live="polite">
      <CrmScrollArea className={styles.leadCounts} aria-label="Lead funnel totals">
        <table className="crm-front-register">
          <thead><tr><th scope="col">Measure</th><th scope="col">{selectedLabel}</th><th scope="col">To Date</th></tr></thead>
          <tbody>{volumeRows.map(({ key, label }) => <tr key={key}>
            <th scope="row">{label}</th><td>{number.format(selected[key])}</td><td>{number.format(funnel.total[key])}</td>
          </tr>)}</tbody>
        </table>
      </CrmScrollArea>
      <div className={styles.leadConversions}>
        {conversionRows.map(({ label, numerator, denominator, summary }) => {
          const monthly = conversion(selected, numerator, denominator);
          const total = conversion(funnel.total, numerator, denominator);
          return <article className={styles.leadMetric} key={label}>
            <h3>{label}</h3>
            <div className={styles.leadMetricValues}>
              <div><span>Selected Month</span><strong>{monthly === undefined ? "—" : percent.format(monthly)}</strong></div>
              <div><span>To Date</span><strong>{total === undefined ? "—" : percent.format(total)}</strong></div>
              <div className={styles.conversionRing} aria-hidden="true" style={{ background: `conic-gradient(var(--work-primary) ${(total ?? 0) * 100}%, var(--work-line) 0)` }} />
            </div>
            <small>{summary}</small>
          </article>;
        })}
        <article className={styles.leadMetric}>
          <h3>Leads per Sale</h3>
          <div className={styles.leadMetricValues}>
            <div><span>Selected Month</span><strong>{leadsPerSale(selected)}</strong></div>
            <div><span>To Date</span><strong>{leadsPerSale(funnel.total)}</strong></div>
          </div>
          <small>Eligible leads ÷ sold leads</small>
        </article>
      </div>
    </div>
    <p className={styles.leadFunnelNote}>Eligible leads exclude rejected leads. Leads Written counts the leads you created in the selected month. Sold counts each lead once.</p>
  </section>;
}
