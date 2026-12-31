"use client";

import { crmDateFormatter } from "@/lib/crm-date.mjs";
import { Fragment, useEffect, useState, type ReactNode } from "react";
import { allocationYear, latestRepNumbers } from "@/lib/leads/rep-numbering";
import { restoreStageReferences } from "@/lib/leads/stage-reference-history";
import Link from "@/components/review-link";
import { getSydneyMonthCycle } from "@/lib/month-cycle.mjs";
import type { DealStage } from "@/lib/preview-deals";
import { getRepClosedComms } from "../rep-commissions/rep-commissions-panel";
import { MeetingReminderLog } from "./meeting-reminder-log";
import { RepPerformance } from "./rep-performance";
import { RepLeadFunnelPanel } from "./rep-lead-funnel";
import type { RepDashboardData } from "./rep-dashboard-data";
import styles from "./rep-overview.module.css";

const proposalStages = new Set<DealStage>(["Prepare Proposal", "Proposal Sent", "Follow Up", "Negotiation"]);
const meetingDate = crmDateFormatter({
  day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Australia/Sydney",
});
const calendarDay = new Intl.DateTimeFormat("sv-SE", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: "Australia/Sydney" });
const money = new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD", maximumFractionDigits: 0 });
const percent = new Intl.NumberFormat("en-AU", { style: "percent", maximumFractionDigits: 1 });
const previewSize = 3;

type PreviewRow = { id: string; title: string; subtitle: string; href?: string; detail?: string };

function PreviewPanel({ title, href, action = "View all", rows, empty, count, children }: {
  title: string;
  href: string;
  action?: string;
  rows: PreviewRow[];
  empty: string;
  count?: boolean;
  children?: ReactNode;
}) {
  return <section className={styles.previewPanel}>
    <header><h3>{title}{count && <span className={styles.count}> {rows.length}</span>}</h3><Link href={href}>{action}<span aria-hidden="true"> →</span></Link></header>
    {rows.length ? <ul className={styles.previewRows}>{rows.slice(0, previewSize).map(row => <li key={row.id}>
      {row.href ? <Link className={styles.rowText} href={row.href}><strong>{row.title}</strong><span>{row.subtitle}</span></Link>
        : <div className={styles.rowText}><strong>{row.title}</strong><span>{row.subtitle}</span></div>}
      {row.detail && <small>{row.detail}</small>}
    </li>)}</ul> : <p className={styles.empty}>{empty}</p>}
    {children}
  </section>;
}

function Section({ id, title, children }: { id?: string; title: string; children: ReactNode }) {
  const headingId = id && id + "-heading";
  return <section id={id} className={styles.section} aria-labelledby={headingId}>
    <header className={styles.sectionHeader}><h2 id={headingId}>{title}</h2></header>
    <div className={styles.previewGrid}>{children}</div>
  </section>;
}

type RateCounts = { successes: number; total: number };

function StrikeRate({ title, overall, thisMonth, detail, empty }: {
  title: string;
  overall?: RateCounts;
  thisMonth?: RateCounts;
  detail: (value: RateCounts) => string;
  empty: string;
}) {
  return <article className={styles.ratePanel}>
    <h3>{title}</h3>
    <ul className={styles.rateChart}>
      {[{ label: "Overall", counts: overall }, { label: "This Month", counts: thisMonth }].map(({ label, counts }) => {
        const rate = counts?.total ? counts.successes / counts.total : undefined;
        return <li key={label}>
          <div className={styles.rateLabel}><span>{label}</span><strong>{rate === undefined ? "—" : percent.format(rate)}</strong></div>
          {rate === undefined ? <div className={styles.rateTrack} aria-hidden="true" />
            : <progress aria-label={`${title} · ${label}`} max={1} value={rate} />}
          {counts && <small>{counts.total ? detail(counts) : empty}</small>}
        </li>;
      })}
    </ul>
    {!overall && <p>{empty}</p>}
  </article>;
}

export function RepOverview({ rep, snapshot }: { rep: string; snapshot?: RepDashboardData }) {
  const ready = snapshot !== undefined;
  const [references, setReferences] = useState<{ rep: string; year: string; rows: ReturnType<typeof latestRepNumbers> }>();
  const [referenceError, setReferenceError] = useState(false);
  const nowMs = snapshot?.now;
  useEffect(() => {
    if (nowMs === undefined) return;
    let active = true;
    const year = allocationYear(new Date(nowMs).toISOString());
    restoreStageReferences(rep).then(() => {
      if (active) {
        setReferences({ rep, year, rows: latestRepNumbers(rep, year) });
        setReferenceError(false);
      }
    }).catch(() => { if (active) setReferenceError(true); });
    return () => { active = false; };
  }, [rep, nowMs]);
  useEffect(() => {
    if (ready && window.location.hash === "#pipeline-strike-rates") {
      document.getElementById("pipeline-strike-rates")?.scrollIntoView({ block: "start" });
    }
  }, [ready]);

  if (!ready) return <p className={styles.empty} role="status">Loading your sales overview…</p>;

  const { deals, prospects, leadTypeMetrics, leadFunnel, notifications, now, tasks, notes, meetings, meetingReminders, approvals } = snapshot;
  const repQuery = `rep=${encodeURIComponent(rep)}`;
  const workspace = (tab: string, extra: Record<string, string> = {}) =>
    "/rep-dashboard?" + new URLSearchParams({ workspace: tab, rep, ...extra });
  const dealLink = (id: string) => `/deals?${new URLSearchParams({ rep, dealId: id })}`;
  const leadLink = (id: string) => `/rep-leads?${new URLSearchParams({ rep, leadId: id })}`;
  const proposals = deals.filter(deal => proposalStages.has(deal.stage));
  const month = getSydneyMonthCycle(new Date(now)).month;
  const closedDeals = deals.filter(deal => deal.stage === "Sale Won" || deal.stage === "Sale Lost");
  const monthClosures = closedDeals.filter(deal => {
    const date = Date.parse(deal.closedAt ?? deal.wonAt ?? "");
    return Number.isFinite(date) && date <= now && getSydneyMonthCycle(new Date(date)).month === month;
  });
  const comms = getRepClosedComms(rep, deals, now);
  const commsMetrics = [
    { label: "Current Month Comms Earned", amount: comms.earnedThisMonth, source: "Confirmed on deals won this month", empty: "Awaiting confirmed Comms" },
    { label: "Current Month Estimated Comms", amount: comms.estimatedThisMonth, source: "Recorded estimates on deals won this month", empty: "No estimates recorded on deals won this month" },
    { label: "Overall Comms Earned", amount: comms.earnedOverall, source: "Confirmed on all won deals", empty: "Awaiting confirmed Comms" },
  ];
  const upcoming = meetings.filter(item => !item.done && Date.parse(item.at) >= now)
    .map(item => ({ ...item, detail: meetingDate.format(new Date(item.at)) + (item.dateOnly ? " cutoff" : "") }));
  const calendarParams = upcoming.length ? { date: calendarDay.format(new Date(upcoming[0].at)) } : undefined;

  return <div className={styles.overview}>
    <Section title="Your Work">
      <PreviewPanel title="Quick Tasks" href={workspace("tasks")} action="Open My Tasks" rows={tasks.filter(item => !item.done)} empty="No open tasks or lead follow-ups." />
      <PreviewPanel title="Quick Notes" href={workspace("notes")} action="Open Notes" rows={notes} empty="No notes recorded yet." />
      <PreviewPanel title="Upcoming Meetings" href={workspace("calendar", calendarParams)} action="Open calendar" rows={upcoming} empty="No future meetings are scheduled.">
        <MeetingReminderLog scheduled={meetingReminders.scheduled} posted={meetingReminders.posted} />
      </PreviewPanel>
    </Section>
    <Section title="Notifications & Approvals">
      <PreviewPanel title="System Notifications" href={workspace("notifications")} action="Open notifications" rows={notifications.map(item => ({ ...item, subtitle: item.message }))} empty="No system notifications." />
      <PreviewPanel title="Approval Notifications" href={workspace("notifications", { section: "approvals" })} action="Open deal reviews"
        rows={approvals} empty="No deals are awaiting a No Response review." />
    </Section>
    <RepPerformance deals={deals} now={now} />
    {leadFunnel && <RepLeadFunnelPanel funnel={leadFunnel} now={now} />}
    <Section id="lead-type-performance" title="Leads & Close Rates by Lead Type">
      {leadTypeMetrics.map(({ type, leadsOverall, leadsThisMonth, overall, thisMonth }) => <Fragment key={type}>
        <article className={styles.ratePanel}>
          <h3>{type} Leads</h3>
          <ul className={styles.rateChart}>
            <li><div className={styles.rateLabel}><span>Overall</span><strong>{leadsOverall}</strong></div></li>
            <li><div className={styles.rateLabel}><span>This Month</span><strong>{leadsThisMonth}</strong></div></li>
          </ul>
        </article>
        <StrikeRate title={type + " Close Rate"} overall={overall} thisMonth={thisMonth}
          detail={({ successes, total }) => `${successes} of ${total} closed deals won`} empty="No deals closed" />
      </Fragment>)}
    </Section>
    <section className={styles.section} aria-labelledby="dashboard-comms">
      <header className={styles.sectionHeader}>
        <h2 id="dashboard-comms">My Comms</h2>
        <Link className={styles.sectionLink} href={workspace("comms")}>Open My Comms<span aria-hidden="true"> →</span></Link>
      </header>
      <div className={styles.commsGrid}>
        {commsMetrics.map(({ label, amount, source, empty }) => <article className={styles.commsCard} key={label}>
          <h3>{label}</h3>
          <strong>{amount === undefined ? "—" : money.format(amount)}</strong>
          <p>{amount === undefined ? empty : source}</p>
        </article>)}
      </div>
    </section>
    <Section id="pipeline-strike-rates" title="Pipeline & Strike Rates">
      <PreviewPanel title="Proposals in Pipeline" href={`/deals?${repQuery}`} action="Open deals" count rows={proposals.map(deal => ({
        id: deal.id, title: deal.client, subtitle: deal.stage, href: dealLink(deal.id), detail: deal.value > 0 ? money.format(deal.value) : undefined,
      }))} empty="No deals are in a proposal stage." />
      <PreviewPanel title="Prospects in Pipeline" href={`/rep-leads?${repQuery}`} action="Open prospects" count rows={prospects.map(lead => ({
        id: lead.id, title: lead.clientName, subtitle: lead.leadStatus, href: leadLink(lead.id),
      }))} empty="No prospects are waiting to become deals." />
      <StrikeRate title="Proposal → Deal"
        detail={({ successes, total }) => `${successes} of ${total} proposals converted`}
        empty="Awaiting proposal-to-deal conversion records." />
      <StrikeRate title="Deal → Close"
        overall={{ successes: closedDeals.filter(deal => deal.stage === "Sale Won").length, total: closedDeals.length }}
        thisMonth={{ successes: monthClosures.filter(deal => deal.stage === "Sale Won").length, total: monthClosures.length }}
        detail={({ successes, total }) => `${successes} of ${total} closed deals won`}
        empty="No deals closed" />
    </Section>
    <section className={styles.section} aria-label="Latest reference numbers">
      <header className={styles.sectionHeader}><h2>Latest reference numbers · {rep} · {allocationYear(new Date(now).toISOString())}</h2></header>
      {referenceError ? <p role="alert">Could not load reference numbers.</p> : references?.rep === rep && references.year === allocationYear(new Date(now).toISOString()) ?
        <div className={styles.referenceGroups}>
          {[["L", "Leads"], ["D", "Deals & Sale Submission"]].map(([prefix, title]) =>
            <article key={prefix} className={styles.ratePanel}>
              <h3>{title}</h3>
              <dl className={styles.referenceNumbers}>{references.rows.filter(row => row.code.startsWith(prefix)).map(row =>
                <div key={row.code}><dt>{row.label}</dt><dd>{row.latest === "—" ? row.code + " —" : row.latest}</dd></div>
              )}</dl>
            </article>
          )}
        </div> : <p role="status">Loading reference numbers…</p>}
      <p className={styles.empty}>Latest ID issued per category this year. A dash means none issued.</p>
    </section>
  </div>;
}
