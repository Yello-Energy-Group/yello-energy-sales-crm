"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "@/components/review-link";
import { previewLeads } from "@/app/lead-management/page";
import { dealWork, dueDealReminders, workLink } from "@/lib/deal-reminders";
import { getLeadActionFlag, visibleLeadsForViewer } from "@/lib/leads/lead-management";
import { loadCreatedRepLeads, loadMissedContactReviews, loadQualifiedLeads, loadRepWorkspace } from "@/lib/leads/rep-workspace-storage";
import { getSydneyMonthCycle } from "@/lib/month-cycle.mjs";
import { buildNotificationInbox } from "@/lib/notifications";
import type { DealStage } from "@/lib/preview-deals";
import { applyLeadReactivation, loadPreviewDeals, loadReactivationEvents } from "@/lib/reactivation";
import { getRepClosedComms } from "../rep-commissions/rep-commissions-panel";
import { RepPerformance } from "./rep-performance";
import { sampleComms, sampleDashboard, sampleStrikeRates } from "./rep-dashboard-demo";
import styles from "./rep-overview.module.css";

const proposalStages = new Set<DealStage>(["Prepare Proposal", "Proposal Sent", "Follow Up", "Negotiation"]);
const meetingDate = new Intl.DateTimeFormat("en-AU", {
  day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Australia/Sydney",
});
const money = new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD", maximumFractionDigits: 0 });
const percent = new Intl.NumberFormat("en-AU", { style: "percent", maximumFractionDigits: 1 });
const previewSize = 3;

function readOverview(rep: string) {
  const now = Date.now();
  const assignments = loadReactivationEvents();
  const created = loadCreatedRepLeads();
  const stored = loadRepWorkspace();
  const leads = visibleLeadsForViewer(
    [...previewLeads, ...created].map(lead => applyLeadReactivation({ ...lead, ...stored[lead.id] }, assignments)),
    { role: "rep", repName: rep },
  );
  const deals = loadPreviewDeals(loadQualifiedLeads(), assignments).filter(deal => deal.rep === rep);
  const notifications = buildNotificationInbox(
    { role: "Sales Rep", rep },
    leads.filter(lead => lead.id.startsWith("LOCAL-") || lead.contactScheduleSetAt),
    created, assignments, loadMissedContactReviews(), now,
  );
  const work = dealWork(rep);
  return {
    rep, now, leads, deals, work,
    notifications: [...notifications, ...dueDealReminders(rep, now)].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)),
  };
}

type PreviewRow = { id: string; title: string; subtitle: string; href?: string; detail?: string };

function PreviewPanel({ title, href, action = "View all", rows, empty, count }: {
  title: string;
  href: string;
  action?: string;
  rows: PreviewRow[];
  empty: string;
  count?: boolean;
}) {
  return <section className={styles.previewPanel}>
    <header><h3>{title}{count && <span className={styles.count}> {rows.length}</span>}</h3><Link href={href}>{action}<span aria-hidden="true"> →</span></Link></header>
    {rows.length ? <ul className={styles.previewRows}>{rows.slice(0, previewSize).map(row => <li key={row.id}>
      {row.href ? <Link className={styles.rowText} href={row.href}><strong>{row.title}</strong><span>{row.subtitle}</span></Link>
        : <div className={styles.rowText}><strong>{row.title}</strong><span>{row.subtitle}</span></div>}
      {row.detail && <small>{row.detail}</small>}
    </li>)}</ul> : <p className={styles.empty}>{empty}</p>}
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

export function RepOverview({ rep, demo }: { rep: string; demo: boolean }) {
  const [snapshot, setSnapshot] = useState<ReturnType<typeof readOverview>>();
  const ready = snapshot?.rep === rep;
  useEffect(() => {
    const refresh = () => setSnapshot(readOverview(rep));
    refresh();
    const timer = window.setInterval(refresh, 30_000);
    const events = ["focus", "storage", "deal-work-changed"];
    for (const event of events) window.addEventListener(event, refresh);
    return () => {
      window.clearInterval(timer);
      for (const event of events) window.removeEventListener(event, refresh);
    };
  }, [rep]);
  useEffect(() => {
    if (ready && window.location.hash === "#pipeline-strike-rates") {
      document.getElementById("pipeline-strike-rates")?.scrollIntoView({ block: "start" });
    }
  }, [ready]);

  if (!ready) return <p className={styles.empty} role="status">Loading your sales overview…</p>;

  const { deals, leads, notifications, now, work } = snapshot;
  const repQuery = `rep=${encodeURIComponent(rep)}`;
  const workspace = (tab: string) => `/rep-dashboard?workspace=${tab}&${repQuery}`;
  const dealLink = (id: string) => `/deals?${new URLSearchParams({ rep, dealId: id })}`;
  const leadLink = (id: string) => `/rep-leads?${new URLSearchParams({ rep, leadId: id })}`;
  const linkedLeads = new Set(deals.map(deal => deal.leadId));
  const prospects = leads.filter(lead => !linkedLeads.has(lead.id) && lead.leadStatus !== "Rejected" && lead.leadStatus !== "Nurture");
  const proposals = deals.filter(deal => proposalStages.has(deal.stage));
  const approvals = deals.filter(deal => deal.managerApproval);
  const month = getSydneyMonthCycle(new Date(now)).month;
  const closedDeals = deals.filter(deal => deal.stage === "Sale Won" || deal.stage === "Sale Lost");
  const monthClosures = closedDeals.filter(deal => {
    const date = Date.parse(deal.closedAt ?? deal.wonAt ?? "");
    return Number.isFinite(date) && date <= now && getSydneyMonthCycle(new Date(date)).month === month;
  });
  const comms = demo ? sampleComms : getRepClosedComms(rep, deals, now);
  const commsMetrics = [
    { label: "Current Month Comms Earned", amount: comms.earnedThisMonth, source: "Confirmed on deals won this month", empty: "Awaiting confirmed Comms" },
    { label: "Current Month Estimated Comms", amount: comms.estimatedThisMonth, source: "Recorded estimates on deals won this month", empty: "No estimates recorded on deals won this month" },
    { label: "Overall Comms Earned", amount: comms.earnedOverall, source: "Confirmed on all won deals", empty: "Awaiting confirmed Comms" },
  ];
  const sampleRates = demo ? sampleStrikeRates(month) : undefined;
  const displayRows = (key: keyof typeof sampleDashboard, rows: PreviewRow[]) => demo
    ? sampleDashboard[key].map(([title, subtitle, detail], index) => ({ id: key + index, title, subtitle, detail }))
    : rows;
  const tasks = work.filter(item => item.action && !item.done).map(item => ({
    id: item.id, title: item.action, subtitle: item.client, href: workLink(item),
  }));
  const leadTasks = prospects.flatMap(lead => {
    const flag = getLeadActionFlag(lead, new Date(now));
    return flag.needsAction ? [{ id: lead.id, title: flag.reason, subtitle: lead.clientName, href: leadLink(lead.id) }] : [];
  });
  const meetings = [
    ...leads.flatMap(lead => lead.bookDateTime ? [{ id: lead.id, title: lead.clientName, subtitle: "Lead meeting", href: leadLink(lead.id), at: lead.bookDateTime }] : []),
    ...work.flatMap(item => item.calendar && !item.done ? [{ id: item.id, title: item.client, subtitle: item.action || "Deal calendar", href: workLink(item), at: item.calendar }] : []),
  ].filter(item => Date.parse(item.at) >= now)
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
    .map(item => ({ ...item, detail: meetingDate.format(new Date(item.at)) }));

  return <div className={styles.overview}>
    <div className={styles.dataMode} data-demo={demo}>
      <div><strong>{demo ? "Demo data" : "CRM overview"}</strong>{demo && <span>Fictional figures and records for layout review.</span>}</div>
      <Link href={`/rep-dashboard?${repQuery}${demo ? "" : "&demo=1"}`}>{demo ? "Show CRM data" : "Show demo data"}</Link>
    </div>
    <RepPerformance deals={demo ? [] : deals} now={now} demo={demo} />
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
    <Section title="Your Work">
      <PreviewPanel title="Quick Tasks" href={workspace("tasks")} rows={displayRows("tasks", [...tasks, ...leadTasks])} empty="No open tasks or lead follow-ups." />
      <PreviewPanel title="Quick Notes" href={workspace("notes")} rows={displayRows("notes", work.filter(item => item.note).map(item => ({
        id: item.id, title: item.client, subtitle: item.note, href: workLink(item),
      })))} empty="No deal notes recorded yet." />
    </Section>
    <Section title="Notifications & Meetings">
      <PreviewPanel title="System Notifications" href={`/rep-notifications?${repQuery}`} rows={displayRows("notifications", notifications.map(item => ({ ...item, subtitle: item.message })))} empty="No system notifications." />
      <PreviewPanel title="Approval Notifications" href="/approvals" action="Open approvals" rows={displayRows("approvals", approvals.map(deal => ({
        id: deal.id, title: deal.client, subtitle: "Awaiting management approval", href: dealLink(deal.id),
      })))} empty="No deal approvals are awaiting management in your CRM records." />
      <PreviewPanel title="Upcoming Meetings" href={workspace("calendar")} action="Open calendar" rows={displayRows("meetings", meetings)} empty="No future meetings are scheduled." />
    </Section>
    <Section id="pipeline-strike-rates" title="Pipeline & Strike Rates">
      <PreviewPanel title="Proposals in Pipeline" href={`/deals?${repQuery}`} action="Open deals" count rows={displayRows("proposals", proposals.map(deal => ({
        id: deal.id, title: deal.client, subtitle: deal.stage, href: dealLink(deal.id), detail: deal.value > 0 ? money.format(deal.value) : undefined,
      })))} empty="No deals are in a proposal stage." />
      <PreviewPanel title="Prospects in Pipeline" href={`/rep-leads?${repQuery}`} action="Open prospects" count rows={displayRows("prospects", prospects.map(lead => ({
        id: lead.id, title: lead.clientName, subtitle: lead.leadStatus, href: leadLink(lead.id),
      })))} empty="No prospects are waiting to become deals." />
      <StrikeRate title="Proposal → Deal"
        overall={sampleRates && { successes: sampleRates.overall.converted, total: sampleRates.overall.proposals }}
        thisMonth={sampleRates && { successes: sampleRates.thisMonth.converted, total: sampleRates.thisMonth.proposals }}
        detail={({ successes, total }) => `${successes} of ${total} proposals converted`}
        empty="Awaiting proposal-to-deal conversion records." />
      <StrikeRate title="Deal → Close"
        overall={sampleRates ? { successes: sampleRates.overall.won, total: sampleRates.overall.closed }
          : { successes: closedDeals.filter(deal => deal.stage === "Sale Won").length, total: closedDeals.length }}
        thisMonth={sampleRates ? { successes: sampleRates.thisMonth.won, total: sampleRates.thisMonth.closed }
          : { successes: monthClosures.filter(deal => deal.stage === "Sale Won").length, total: monthClosures.length }}
        detail={({ successes, total }) => `${successes} of ${total} closed deals won`}
        empty="No deals closed" />
    </Section>
  </div>;
}
