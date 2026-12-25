"use client";

import Image from "next/image";
import Link from "@/components/review-link";
import { useReviewAdmission } from "@/lib/hosting/browser-admission";
import { useEffect, useMemo, useState } from "react";
import { CrmSidebarNav } from "@/components/crm-sidebar-nav";
import { calculateAverageUsageRate, calculateFullSiteUsage } from "@/lib/assessment-calculations";
import { dealOutcomeFromStage, dealOutcomeStorageKey } from "@/lib/deal-outcome";
import { assessmentProposalPages, getProposalTemplate, proposalTemplates } from "@/lib/proposal-templates";
import { loadQualifiedLeads } from "@/lib/leads/rep-workspace-storage";
import { resolveFoundation, readSavedProfiles, clientProfileStorageKey, type FoundationProfile } from "@/lib/client-foundation";
import { initialDeals, type AssessmentType, type Deal, type DealStage } from "@/lib/preview-deals";
import { loadPreviewDeals, loadReactivationEvents, previewRepName } from "@/lib/reactivation";
import { dealWork, readDealDraft, writeDealWork, type DealWorkItem } from "@/lib/deal-reminders";
import styles from "./deals.module.css";

type DealPage = "summary" | "pipeline" | "space" | "workspace" | "conversation" | "assessment" | "proposal" | "review" | "order";
type ProposalReviewData = { systemType:string; template:string; proposalView:string; clientType:string; decisionMaker:string; clientRequest:string; assessmentReason:string; assessmentPages:string[]; options:Array<{ id:number; configuration:string; price:number }> };

const activeStages: DealStage[] = ["New Deal", "Project Assessment", "Prepare Proposal", "Proposal Sent", "Follow Up", "Negotiation", "Sale Won"];
const parkedStages: DealStage[] = ["Timeframe", "No Response", "Sale Lost"];
const money = new Intl.NumberFormat("en-AU", { style:"currency", currency:"AUD", maximumFractionDigits:0 });
const tabs: { key: DealPage; label: string; number: number }[] = [
  { key:"summary", label:"My Deals", number:1 }, { key:"space", label:"Deal Space", number:2 }, { key:"pipeline", label:"Kanban", number:3 },
  { key:"assessment", label:"Assessment", number:4 }, { key:"proposal", label:"Proposal Generation", number:5 }, { key:"review", label:"View Proposal", number:6 }, { key:"order", label:"Submit Order", number:7 },
];

function gridProviderForNmi(nmi: string) {
  if (nmi.startsWith("431")) return "Endeavour";
  if (nmi.startsWith("410")) return "Ausgrid";
  if (nmi.startsWith("400") || nmi.startsWith("420")) return "Essential";
  return "Awaiting verified NMI prefix";
}

function assessmentDisclaimerFor(type: AssessmentType) {
  if (type === "New Build - Residential") return "Indicative assessment only. This new-build site has no verified historical electricity usage, so projected usage, bills, savings and payback are modelled from an average-household profile and the inputs recorded in this assessment. Actual results may vary materially due to occupancy, appliances, heating and cooling, EV charging, tariffs, weather, shading, system operation, network or export limits and final site or design conditions. No saving, bill amount or payback period is guaranteed. Final design, pricing and performance remain subject to site inspection, engineering, network approval and the signed proposal.";
  if (type === "SME - Commercial") return "Indicative commercial assessment only. Results are based on the bills, interval data, operating hours, tariff and site inputs supplied. Changes to operating hours, equipment, demand charges, tariffs, occupancy, weather, export limits or final design may materially change usage, savings and payback. No saving, bill amount or payback period is guaranteed.";
  if (type === "Retail - Commercial") return "Indicative retail-site assessment only. Results depend on the supplied trading hours, occupancy, refrigeration, heating and cooling, equipment loads, tariff, interval data and site inputs. Actual operation, seasonal demand, tariffs, export limits and final design may materially change usage, savings and payback. No saving, bill amount or payback period is guaranteed.";
  return "Indicative residential assessment only. Results are based on the verified bill, available interval data, tariff and site inputs recorded for this assessment. Household behaviour, appliances, tariffs, weather, shading, system operation, export limits and final design may materially change bills, savings and payback. No saving, bill amount or payback period is guaranteed.";
}

type ProposalEntry = { prices: number[]; at: string };
const proposalLogKey = (id: string) => `yeg-deal-proposals:${id}`;
function readProposalLog(id: string): ProposalEntry[] {
  try {
    const records = JSON.parse(localStorage.getItem(proposalLogKey(id)) ?? "[]");
    return Array.isArray(records) ? records.filter((r: ProposalEntry) =>
      r && Array.isArray(r.prices) && r.prices.length && r.prices.every(Number.isFinite) && Number.isFinite(Date.parse(r.at))) : [];
  } catch { return []; }
}
function logDate(value?: string) {
  if (!value || !Number.isFinite(Date.parse(value))) return "—";
  const day = new Date(value);
  const date = day.toLocaleDateString("en-AU", { timeZone:"Australia/Sydney", day:"numeric", month:"long", year:"numeric" });
  if (value.length === 10) return date;
  const time = day.toLocaleTimeString("en-AU", { timeZone:"Australia/Sydney", hour:"numeric", minute:"2-digit", hour12:true });
  return date + " " + time.replace(/\s/g,"").toUpperCase();
}

const emptySearch = { query: "", stage: "", month: "", year: "" };
const months = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const dateFormatter = new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Sydney", month: "2-digit", year: "numeric" });
function period(date?: string): Record<string,string> {
  if (!date || !Number.isFinite(Date.parse(date))) return {};
  return Object.fromEntries(dateFormatter.formatToParts(new Date(date)).map(part => [part.type, part.value]));
}

export default function DealsWorkspace({ initialView, requestedRep, requestedDealId, requestedWorkspace }: { initialView:"rep"|"management"; requestedRep?: string; requestedDealId?: string; requestedWorkspace?: "assessment" | "performance" }) {
  const { open: admitSelection, cancel: cancelSelection } = useReviewAdmission();
  const repName = previewRepName(requestedRep);
  const [view, setView] = useState(initialView);
  const [page, setPage] = useState<DealPage>(requestedWorkspace === "assessment" ? "assessment" : "summary");
  const [metric, setMetric] = useState("");
  const [targets, setTargets] = useState<Record<string,number>>({});
  const [targetRep, setTargetRep] = useState(repName);
  const [targetInput, setTargetInput] = useState("");
  useEffect(() => {
    try { setTargets(JSON.parse(localStorage.getItem("yeg-monthly-sales-targets") || "{}") || {}); } catch { setTargets({}); }
  }, []);
  const [draft, setDraft] = useState(emptySearch);
  const [applied, setApplied] = useState(emptySearch);
  const [dealRows, setDealRows] = useState<Deal[]>(initialDeals);
  const [selectedDeal, setSelected] = useState<Deal>();
  useEffect(() => {
    const profiles = readSavedProfiles<FoundationProfile>();
    const current = loadPreviewDeals(loadQualifiedLeads()).map((deal) => {
      const { phone, email } = resolveFoundation(deal, profiles);
      const log = readProposalLog(deal.id);
      const latest = [deal.updatedAt, ...log.map(entry => entry.at)].filter((v): v is string => Boolean(v)).sort((a,b) => Date.parse(b)-Date.parse(a))[0];
      return { ...deal, phone, email, updatedAt: latest, proposalPrices: log.length ? [...(deal.proposalPrices ?? []), ...log.map(entry => entry.prices)] : deal.proposalPrices };
    });
    const requested = current.find((deal) => deal.id === requestedDealId && (initialView === "management" || deal.rep === repName));
    const nextDeal = requested ?? current.find((deal) => initialView === "management" || deal.rep === repName);
    setDealRows(current);
    setSelected(nextDeal);
    if (requestedWorkspace === "assessment" && nextDeal) setPage("assessment");
    else setPage(requestedWorkspace === "performance" || !requested ? "summary" : "space");
  }, [initialView, repName, requestedDealId, requestedWorkspace]);
  const [proposalReview, setProposalReview] = useState<ProposalReviewData | null>(null);
  const visibleDeals = useMemo(() => dealRows.filter((deal) => view === "management" || deal.rep === repName), [dealRows, view, repName]);
  const nowYear = Number(period(new Date().toISOString()).year);
  const years = new Set(visibleDeals.map(d => Number(period(d.createdAt).year)).filter(Boolean));
  for (let y = nowYear; y <= 2030; y++) years.add(y);
  const yearOptions = [nowYear, ...[...years].filter(y => y < nowYear).sort((a,b) => b-a), ...[...years].filter(y => y > nowYear).sort((a,b) => a-b)];
  const shown = visibleDeals.filter(deal => {
    const term = applied.query.trim().toLowerCase();
    const digits = term.replace(/[^0-9]/g, "");
    const phoneMatch = digits.length > 0 && /^[+0-9 ().-]+$/.test(term) && deal.phone.replace(/[^0-9]/g, "").includes(digits);
    const date = period(deal.createdAt);
    return (phoneMatch || [deal.client, deal.address, deal.location].some(value => value.toLowerCase().includes(term)))
      && (!applied.stage || applied.stage === deal.stage)
      && (!applied.month || applied.month === date.month)
      && (!applied.year || applied.year === date.year);
  });
  const today = period(new Date().toISOString());
  const month = applied.month || today.month;
  const year = applied.year || today.year;
  const monthLabel = months[Number(month)-1] + " " + year;
  const reps = Array.from(new Set(visibleDeals.map(d => d.rep)));
  const keyFor = (rep: string) => JSON.stringify([year,month,rep]);
  const targetKnown = reps.length > 0 && reps.every(rep => targets[keyFor(rep)] > 0);
  const target = reps.reduce((total,rep) => total + (targets[keyFor(rep)] || 0), 0);
  const proposals = shown.filter(d => d.proposalPrices?.length);
  const newClients = shown.filter(d => d.stage === "New Deal");
  const negotiating = shown.filter(d => d.stage === "Negotiation");
  const won = shown.filter(d => d.stage === "Sale Won");
  const closed = shown.filter(d => d.stage === "Sale Won" || d.stage === "Sale Lost");
  const inTargetMonth = (d: Deal) => {
    const date = period(d.wonAt);
    return d.stage === "Sale Won" && date.month === month && date.year === year;
  };
  const monthlyWins = won.filter(inTargetMonth);
  const totalValue = (deals: Deal[]) => deals.reduce((total,d) => total + d.value, 0);
  const sales = totalValue(monthlyWins);
  const proposalOptions = proposals.flatMap(d => d.proposalPrices ?? []);
  const proposalValue = proposalOptions.reduce((total,prices) => total + (prices.length ? prices.reduce((a,b) => a+b,0)/prices.length : 0),0);
  const kpis = [
    {label:"Monthly Target", value:targetKnown ? money.format(target) : "Not set", detail:monthLabel, rows:monthlyWins},
    {label:"Target Milestone", value:targetKnown ? sales === target ? "Target reached" : money.format(Math.abs(target-sales)) + (sales > target ? " ahead" : " to go") : "—", detail:targetKnown ? Math.round(100*sales/target)+"% achieved · matching sales" : "Monthly target needed", rows:monthlyWins},
    {label:"New Clients", value:newClients.length, detail:"New Deal stage", rows:newClients},
    {label:"No. of Proposals", value:proposalOptions.length, detail:"Recorded proposals", rows:proposals},
    {label:"Negotiation Mode", value:negotiating.length, detail:"Deals in negotiation", rows:negotiating},
    {label:"Proposal Value", value:money.format(proposalValue), detail:"Average option price per proposal", rows:proposals},
    {label:"Sales Won", value:money.format(totalValue(won)), detail:won.length + (won.length === 1 ? " sale" : " sales"), rows:won},
    {label:"Strike Rate", value:closed.length ? Math.round(100*won.length/closed.length)+"%" : "—", detail:won.length+" won / "+closed.length+" closed", rows:closed},
  ];
  const registerDeals = kpis.find(k => k.label === metric)?.rows ?? shown;
  const selected = visibleDeals.find((deal) => deal.id === selectedDeal?.id) ?? visibleDeals[0];
  const openDeal = (deal: Deal) => void admitSelection(() => {
    setSelected(deal);
    setPage("space");
  });
  const changePage = (target: DealPage) => {
    if (target === page) {
      cancelSelection();
      return;
    }
    void admitSelection(() => {
      setPage(target);
    });
  };
  const changeView = (nextView: typeof view) => {
    if (nextView === view && page === "summary") {
      cancelSelection();
      return;
    }
    void admitSelection(() => {
      setView(nextView);
      setPage("summary");
    });
  };
  const changeStage = (dealId:string, stage:DealStage) => {
    const deal = dealRows.find((row) => row.id === dealId);
    const updatedAt = new Date().toISOString();
    if (deal) {
      if (deal.stage !== stage) writeDealWork({id:crypto.randomUUID(), rep:deal.rep, dealId, client:deal.client, created:updatedAt, type:"Stage changed", activity:deal.stage + " → " + stage, note:"", action:""});
      window.localStorage.setItem(dealOutcomeStorageKey(dealId), JSON.stringify({
        dealId,
        repName: deal.rep,
        dealStage: stage,
        outcome: dealOutcomeFromStage(stage),
        updatedAt,
      }));
    }
    setDealRows((current) => current.map((row) => row.id === dealId ? { ...row, stage, updatedAt, wonAt: stage === "Sale Won" ? updatedAt : undefined, managerApproval:stage === "No Response" } : row));
    setSelected((current) => current?.id === dealId ? { ...current, stage, managerApproval:stage === "No Response" } : current);
  };

  return <main className={styles.app} data-rep={view === "rep" ? repName : undefined}>
    <aside className={styles.sidebar}><div className={styles.logo}><Image src="/yello-energy-group-logo.jpg" alt="Yello Energy Group" width={529} height={139} priority /></div><CrmSidebarNav active={view === "rep" && page === "assessment" ? "site-assessment" : view === "rep" && page === "summary" && requestedWorkspace === "performance" ? "sales-performance" : "deals"} view={view} previewRep={repName} /></aside>
    <section className={styles.workspace}>
      <header className={styles.topbar}><div><span>{page === "space" ? "Deal Space" : "DEAL COMMAND"}</span><strong>{view === "rep" ? `My Deals · ${repName}` : "Pipeline control tower"}</strong></div><div className={styles.switch}><button className={view === "rep" ? styles.active : ""} onClick={() => changeView("rep")}>Rep view</button><button className={view === "management" ? styles.active : ""} onClick={() => changeView("management")}>Management</button></div></header>
      <nav className={styles.dealTabs} aria-label="Deal workspace pages">{tabs.map((tab) => <button key={tab.key} disabled={!selected && tab.key !== "summary" && tab.key !== "pipeline"} className={page === tab.key ? styles.activeTab : ""} onClick={() => changePage(tab.key)}><i>{tab.number}</i><span>{tab.label}</span></button>)}</nav>
      <div className={styles.content}>
        {selected && (page === "space" || page === "workspace" || page === "conversation") ? (
          <header className={`${styles.hero} ${styles.clientHero}`}>
            <div>
              <span>{selected.id} · {selected.system} · {selected.stage}{selected.relatedDealId && ` · Previous deal ${selected.relatedDealId}`}</span>
              <h1>{selected.client}</h1>
              <p>{selected.location} · {selected.address}</p>
            </div>
            <ContactDetails key={selected.id} deal={selected} />
            <aside><b>Next action</b><strong>{selected.next}</strong><small>{selected.due}</small></aside>
          </header>
        ) : page === "assessment" && selected ? null : (
          <section className={styles.hero}><div><span>SELL WITH CLARITY</span><h1>{page === "summary" ? "Know who needs you next." : page === "pipeline" ? "Deal Kanban" : selected?.client ?? "No assigned deals"}</h1><p>{page === "summary" ? "One warm, practical view of every deal, conversation and next action." : page === "pipeline" ? "" : selected && `${selected.id} · ${selected.system} · ${selected.stage}${selected.relatedDealId ? ` · Previous deal ${selected.relatedDealId}` : ""}`}</p></div></section>
        )}
        {page === "summary" && <section id="sales-performance" className={styles.salesMetrics} aria-label="Sales performance">
          <header><h2>{view === "management" ? "Team sales" : repName + "’s sales"}</h2><span>Target month · {monthLabel}</span></header>
          <div className={styles.metricGrid}>{kpis.map(card => <button type="button" key={card.label} data-target-state={card.rows === monthlyWins ? (targetKnown ? (sales >= target ? "reached" : "below") : "unset") : undefined} aria-pressed={metric === card.label}
            onClick={() => setMetric(current => current === card.label ? "" : card.label)}>
            <span>{card.label}</span><strong>{card.value}</strong><small>{card.detail}</small>
          </button>)}</div>
          {view === "management" && <details><summary>Set monthly target</summary><form onSubmit={e => {
            e.preventDefault();
            const next = { ...targets, [keyFor(targetRep)]: Number(targetInput) };
            localStorage.setItem("yeg-monthly-sales-targets", JSON.stringify(next));
            setTargets(next); setTargetInput("");
          }}>
            <label>Rep <select value={targetRep} onChange={e => setTargetRep(e.target.value)}>{reps.map(r => <option key={r}>{r}</option>)}</select></label>
            <label>{monthLabel} target ($) <input required type="number" min="1" step="0.01" value={targetInput} onChange={e => setTargetInput(e.target.value)} /></label>
            <button>Save target</button>
          </form></details>}
        </section>}
        {(page === "summary" || page === "pipeline") && <form className={styles.dealFilters} aria-label="Search deals" onSubmit={event => {
          event.preventDefault();
          void admitSelection(() => { setApplied(draft); setMetric(""); });
        }}>
          <label>Client Name, Address or Phone<input type="search" value={draft.query} onChange={e => setDraft({ ...draft, query: e.target.value })} /></label>
          <label>Stage<select value={draft.stage} onChange={e => setDraft({ ...draft, stage: e.target.value })}><option value="">All</option>{[...activeStages, ...parkedStages].map(stage => <option key={stage}>{stage}</option>)}</select></label>
          <label>Month<select value={draft.month} onChange={e => setDraft({ ...draft, month: e.target.value })}><option value="">All</option>{months.map((m,i) => <option key={m} value={String(i+1).padStart(2,"0")}>{m}</option>)}</select></label>
          <label>Year<select value={draft.year} onChange={e => setDraft({ ...draft, year: e.target.value })}><option value="">All</option>{yearOptions.map(y => <option key={y}>{y}</option>)}</select></label>
          <button type="submit">Submit</button><button type="button" onClick={() => { cancelSelection(); setDraft(emptySearch); setApplied(emptySearch); setMetric(""); }}>Clear</button>
        </form>}
        {page === "summary" && <DealsSummary deals={registerDeals} management={view === "management"} onOpen={openDeal} />}
        {page === "pipeline" && <Pipeline deals={shown} management={view === "management"} onOpen={openDeal} onStageChange={changeStage} />}
        {(page === "space" || page === "workspace" || page === "conversation") && selected && <DealSpace key={selected.id} deal={selected} management={view === "management"} />}
        {page === "assessment" && selected && <Assessment key={selected.id} deals={visibleDeals} onSelect={setSelected} deal={selected} management={view === "management"} onNavigate={changePage} admitSelection={admitSelection} />}
        {page === "proposal" && selected && <Proposal deal={selected} onNavigate={changePage} onGenerate={proposal => {
          const entry = { at: new Date().toISOString(), prices: proposal.options.map(option => option.price) };
          const previous = readProposalLog(selected.id);
          localStorage.setItem(proposalLogKey(selected.id), JSON.stringify([...previous, entry]));
          setDealRows(rows => rows.map(row => row.id === selected.id ? {
            ...row, updatedAt: entry.at, proposalPrices: [...(row.proposalPrices ?? []), entry.prices],
          } : row));
          setProposalReview(proposal);
        }} />}
        {page === "review" && selected && <ViewProposal deal={selected} proposal={proposalReview} onNavigate={changePage} />}
        {page === "order" && selected && <SubmitOrder deal={selected} onNavigate={changePage} />}
      </div>
    </section>
  </main>;
}

function DealsSummary({ deals: visibleDeals, management, onOpen }: { deals: Deal[]; management:boolean; onOpen:(deal:Deal, page?:DealPage)=>void }) {
  return <section className={styles.summaryPanel}>
    <header><div><span>{management ? "TEAM DEAL REGISTER" : "MY DEALS"}</span><h2>Deal register</h2></div><b>{visibleDeals.length} DEALS</b></header>
    <div className={styles.dealTable}>
      <div className={styles.tableHead}>
        <span>Client Name</span><span>Location</span><span>Status</span><span>Deal Type</span><span>No. of Proposals</span><span>Average Price</span><span>Creation Log</span><span>Last Update Log</span>
      </div>
      {visibleDeals.map((deal) => {
        const prices = deal.proposalPrices?.flat() ?? [];
        const average = prices.length ? prices.reduce((sum, price) => sum + price, 0) / prices.length : null;
        return <article key={deal.id}>
        <div className={styles.clientIdentity}>
          <button className={styles.clientCell} onClick={() => onOpen(deal)}>
            <strong>{deal.client}</strong>
          </button>
          <ContactDetails deal={deal} />
          <small className={styles.clientReference}>{deal.id}{management && ` · ${deal.rep}`}</small>
        </div>
        <p className={styles.locationCell}><b>{deal.location}</b><small>{deal.address}</small></p>
        <div className={styles.stageCell}><span className={styles.stageBadge}>{deal.stage}</span></div>
        <div className={styles.stageCell}><span className={styles.stageBadge}>{deal.system}</span></div>
        <p>{deal.proposalPrices?.length ?? "—"}</p>
        <p>{average === null ? "—" : money.format(average)}</p>
        <p>{logDate(deal.createdAt)}</p>
        <p>{logDate(deal.updatedAt)}</p>
      </article>; })}
    </div>
  </section>;
}

function Pipeline({ deals: visibleDeals, management, onOpen, onStageChange }: { deals:Deal[]; management:boolean; onOpen:(deal:Deal)=>void; onStageChange:(dealId:string, stage:DealStage)=>void }) {
  const lane = (laneStages:DealStage[]) => <div className={styles.board}>{laneStages.map((stage) => <div className={styles.column} key={stage}><header><span>{stage}</span><b>{visibleDeals.filter((deal) => deal.stage === stage).length}</b></header><div className={styles.columnBody}>{visibleDeals.filter((deal) => deal.stage === stage).map((deal) => <DealCard key={deal.id} deal={deal} management={management} open={() => onOpen(deal)} onStageChange={(next) => onStageChange(deal.id, next)} />)}</div></div>)}</div>;
  return <section className={styles.pipelineBoard} aria-label="Deal Kanban"><header><div><span>CONTROLLED DEAL STATUS</span><p>Cards move when a status is saved. Reps do not drag records between stages.</p></div></header><div className={styles.kanbanTrack} role="region" aria-label="Deal stages" tabIndex={0}>
      <div className={styles.kanbanGroup}><div className={styles.laneGroupTitle}>Active</div>{lane(activeStages)}</div>
      <div className={styles.kanbanGroup}><div className={styles.laneGroupTitle}>Outside of Active</div>{lane(parkedStages)}</div>
    </div></section>;
}

function DealWorkspace({ deal, management, onNavigate }: { deal:Deal; management:boolean; onNavigate:(page:DealPage)=>void }) {
  return <section className={styles.dealWorkspace}><div className={styles.dealMain}><header><div><span>{deal.id} · {deal.stage}</span><h2>{deal.client}</h2><p>{deal.address}</p></div><ContactDetails deal={deal} /></header><div className={styles.progressCard}><span>DEAL PROGRESS</span><div><i style={{ width:`${deal.progress}%` }} /></div><strong>{deal.progress}%</strong></div><div className={styles.nextAction}><span>NEXT BEST ACTION</span><h3>{deal.next}</h3><p>{deal.due}</p><button>Complete & Set Next Action</button></div><div className={styles.workspaceGrid}><article><span>PROJECT</span><strong>{deal.system}</strong><small>{deal.assessmentType} assessment</small></article><article><span>PROPOSAL SIGNAL</span><strong>{deal.proposal}</strong><small>{deal.signal}</small></article><article><span>LAST CONVERSATION</span><strong>{deal.lastConversation}</strong><small>Open Conversation Summary for full context</small></article>{!management && <article><span>ESTIMATED COMMS</span><strong>{money.format(deal.comms)}</strong><small>Estimate only until management approval</small></article>}</div></div><aside className={styles.dealSide}><section><span>CLIENT CONTACT</span><a href={`tel:${deal.phone}`}>☎ {deal.phone}</a><a href={`mailto:${deal.email}`}>✉ {deal.email}</a></section><section><span>WORK THE DEAL</span><button onClick={() => onNavigate("conversation")}>Record Conversation</button><button onClick={() => onNavigate("assessment")}>Open Assessment</button><button onClick={() => onNavigate("proposal")}>Build Proposal</button><button onClick={() => onNavigate("review")}>View Proposal</button><button onClick={() => onNavigate("order")}>Check Submit Order</button></section><section><span>CLIENT HISTORY</span><p>Every saved conversation, message, stage change and promise remains in chronological order.</p><Link href="/client-activity">Open Activity Log</Link></section></aside></section>;
}

function ConversationSummary({ deal, onNavigate }: { deal:Deal; onNavigate:(page:DealPage)=>void }) {
  const [channel, setChannel] = useState("Phone Call");
  const [person, setPerson] = useState("");
  const [summary, setSummary] = useState("");
  const [priorities, setPriorities] = useState("");
  const [objections, setObjections] = useState("");
  const [commitments, setCommitments] = useState("");
  const [outcome, setOutcome] = useState("Follow Up");
  const [timeframeReason, setTimeframeReason] = useState("");
  const [decisionDate, setDecisionDate] = useState("");
  const [nextAction, setNextAction] = useState("");
  const [followUp, setFollowUp] = useState("");
  const [saved, setSaved] = useState(false);
  const timeframeRequired = outcome === "Timeframe";
  const lostRequired = outcome === "Sale Lost";
  const nextActionRequired = !["Sale Won","Sale Lost"].includes(outcome);
  const ready = Boolean(person.trim() && summary.trim() && priorities.trim() && (!timeframeRequired || (timeframeReason.trim() && decisionDate)) && (!lostRequired || objections.trim()) && (!nextActionRequired || (nextAction.trim() && followUp)));
  const quickPrompts = ["Proposal Review", "Pricing Discussion", "Finance Discussion", "Project Questions", "Follow-Up", "No Response"];
  const history = [
    { when:"Today · 10:16 AM", channel:"Email", title:"Proposal opened", detail:"Client returned to the proposal and viewed the options page.", next:"Call after proposal review" },
    { when:"Yesterday · 3:42 PM", channel:"Phone Call", title:"Proposal questions discussed", detail:"Client asked about battery warranty and finance repayment options.", next:"Send finance comparison" },
    { when:"29 Oct · 11:08 AM", channel:"SMS", title:"Assessment appointment confirmed", detail:"Client confirmed availability and meter access.", next:"Complete project assessment" },
  ];
  return <section className={styles.conversationPage}><header className={styles.sectionTitle}><div><span>CONVERSATION SUMMARY</span><h2>Remember the person—not just the pipeline stage.</h2><p>Capture what mattered, what was promised and exactly what should happen next.</p></div><b>{saved ? "SAVED" : "REP ACTION"}</b></header><div className={styles.conversationIntro}><div><span>{deal.id}</span><h3>{deal.client}</h3><p>{deal.phone} · {deal.email}</p></div><ContactDetails deal={deal} /><aside><strong>LAST CONVERSATION</strong><span>{deal.lastConversation}</span></aside></div><nav className={styles.conversationPrompts} aria-label="Conversation summary starters"><span>QUICK START</span>{quickPrompts.map((prompt) => <button key={prompt} onClick={() => { setOutcome(prompt === "No Response" ? "No Response" : "Follow Up"); setSummary(`${prompt}: `); }}>{prompt}</button>)}</nav><div className={styles.conversationLayout}><section className={styles.conversationForm}><header><span>LOG THE CONVERSATION</span><h3>What did you learn?</h3><p>Connected calls, emails and messages will prefill what the system knows. The rep verifies and adds the human context.</p></header><div className={styles.conversationMeta}><label><span>Contact Method</span><select value={channel} onChange={(event) => setChannel(event.target.value)}><option>Phone Call</option><option>SMS</option><option>Email</option><option>WhatsApp</option><option>Video Meeting</option><option>Face to Face</option><option>No Response Attempt</option></select></label><label><span>Person Spoken To</span><input value={person} onChange={(event) => setPerson(event.target.value)} placeholder="Name and relationship to decision" /></label><label><span>Conversation Outcome</span><select value={outcome} onChange={(event) => setOutcome(event.target.value)}><option>Follow Up</option><option>Project Assessment</option><option>Prepare Proposal</option><option>Proposal Sent</option><option>Negotiation</option><option>Timeframe</option><option>No Response</option><option>Sale Won</option><option>Sale Lost</option></select></label></div><div className={styles.conversationText}><label><span>Conversation Summary</span><textarea value={summary} onChange={(event) => setSummary(event.target.value)} placeholder="What did the client say? What changed since the last conversation?" /></label><label><span>Client Priorities & Buying Signals</span><textarea value={priorities} onChange={(event) => setPriorities(event.target.value)} placeholder="Price, quality, savings, finance, timing, trust, technical detail, urgency or another priority." /></label><label><span>Questions, Concerns or Objections</span><textarea value={objections} onChange={(event) => setObjections(event.target.value)} placeholder="Record the concern in the client's own words where useful." /></label><label><span>Promises & Commitments</span><textarea value={commitments} onChange={(event) => setCommitments(event.target.value)} placeholder="What did we promise? What did the client agree to provide or do?" /></label></div>{timeframeRequired && <div className={styles.conditionalConversation}><strong>TIMEFRAME DETAILS REQUIRED</strong><label><span>Why does the client need more time?</span><input value={timeframeReason} onChange={(event) => setTimeframeReason(event.target.value)} placeholder="Reason given by the client" /></label><label><span>Expected Decision Date</span><input type="date" value={decisionDate} onChange={(event) => setDecisionDate(event.target.value)} /></label></div>}{nextActionRequired && <div className={styles.nextConversation}><label><span>Follow-Up Date & Time</span><input type="datetime-local" value={followUp} onChange={(event) => setFollowUp(event.target.value)} /></label></div>}<div className={styles.saveConversation}><div><b>{ready ? "READY TO SAVE" : "COMPLETE THE CLIENT CONTEXT"}</b><span>Saving updates the Deal summary, stage, next action, reminder and append-only Activity Log.</span></div><button disabled={!ready} onClick={() => setSaved(true)}>Save Conversation</button></div></section><aside className={styles.conversationHistory}><header><span>CLIENT CONVERSATION HISTORY</span><h3>Latest to oldest</h3></header>{history.map((item) => <article key={`${item.when}-${item.title}`}><div><span>{item.channel}</span><time>{item.when}</time></div><h4>{item.title}</h4><p>{item.detail}</p><small>Next: {item.next}</small></article>)}<Link href="/client-activity">Open Complete Activity Log</Link></aside></div><footer className={styles.stageActions}><button onClick={() => onNavigate("workspace")}>← Return to Deal</button><button onClick={() => onNavigate("assessment")}>Continue to Assessment →</button></footer></section>;
}

type DealNote = { id:number; when:string; type:string; text:string; next:string; private:boolean };

function DealSpace({ deal, management }: { deal:Deal; management:boolean }) {
  const noteTypes = ["Call / Conversation", "Email, SMS or WhatsApp", "Client Request", "Objection / Reason", "Follow-Up", "Timeframe", "Private Rep Note"];
  const [noteType, setNoteType] = useState(noteTypes[0]);
  const [note, setNote] = useState("");
  const [nextAction, setNextAction] = useState("");
  const [timeframeReason, setTimeframeReason] = useState("");
  const [decisionDate, setDecisionDate] = useState("");
  const [sampleEntries] = useState<DealNote[]>(deal.relatedDealId ? [] : [
    { id:3, when:"Today · 10:16 AM", type:"Email, SMS or WhatsApp", text:"Client opened the proposal and returned to the options page.", next:"Call after proposal review", private:false },
    { id:2, when:"Yesterday · 3:42 PM", type:"Call / Conversation", text:"Client asked about battery warranty and finance repayments.", next:"Send finance comparison", private:false },
    { id:1, when:"29 Oct · 11:08 AM", type:"Private Rep Note", text:"Client responds best after 4 PM and prefers short explanations first.", next:"Use concise call opening", private:true },
  ]);
  const [feedback, setFeedback] = useState("");
  useEffect(() => {
    const draft = readDealDraft(new URLSearchParams(location.search).get("draft"));
    if (!draft || draft.rep !== deal.rep || draft.dealId !== deal.id) return;
    setNoteType(draft.type); setNote(draft.note); setNextAction(draft.action);
    setTimeframeReason(draft.timeframeReason); setDecisionDate(draft.decisionDate);
  }, [deal.id, deal.rep]);
  function openDashboard(workspace: "notes" | "calendar" | "reminders") {
    const key = crypto.randomUUID();
    const previous = readDealDraft(new URLSearchParams(location.search).get("draft"));
    try {
      sessionStorage.setItem("deal-dashboard:" + key, JSON.stringify({
        rep:deal.rep, dealId:deal.id, client:deal.client, management, type:noteType,
        note, action:nextAction, timeframeReason, decisionDate,
        dates:previous?.dealId === deal.id && previous.rep === deal.rep ? previous.dates : undefined,
      }));
    } catch { setFeedback("Unable to carry this deal to the dashboard. Your draft is still here."); return; }
    location.assign("/rep-dashboard?" + new URLSearchParams({rep:deal.rep, dealId:deal.id, workspace, draft:key}));
  }
  const [saved, setSaved] = useState<DealWorkItem[]>([]);
  useEffect(() => {
    const refresh = () => setSaved(dealWork(deal.rep).filter(item => item.dealId === deal.id));
    refresh();
    const returned = new URLSearchParams(location.search).get("savedActivity");
    if (returned && dealWork(deal.rep).some(item => item.dealId === deal.id && item.id === returned)) {
      setFeedback("Saved to Deal Activity.");
      requestAnimationFrame(() => document.getElementById("deal-log-heading")?.scrollIntoView({block:"center"}));
    }
    window.addEventListener("storage", refresh);
    window.addEventListener("deal-work-changed", refresh);
    return () => { window.removeEventListener("storage", refresh); window.removeEventListener("deal-work-changed", refresh); };
  }, [deal.id, deal.rep]);
  const entries = [...saved.filter(item => !management || item.type !== "Private Rep Note").map(item => ({
    id: item.id, at: item.created, when: new Date(item.created).toLocaleString("en-AU"), type: item.reminder ? "Reminder set" : item.calendar ? "Calendar event booked" : item.note ? "Note · " + item.type : item.type,
    text: [item.note || item.activity || item.action, (item.calendar || item.reminder) && item.note && item.action !== item.note && item.action, (item.calendar || item.reminder) && new Date((item.calendar || item.reminder)!).toLocaleString("en-AU")].filter(Boolean).join(" · "), next: item.action, private: item.type === "Private Rep Note",
  })), ...sampleEntries.filter(item => !management || !item.private)];
  const timeframe = noteType === "Timeframe";
  const ready = Boolean(note.trim());
  function record() {
    const text = [note.trim(), timeframe && timeframeReason.trim() && "Reason: " + timeframeReason.trim(),
      timeframe && decisionDate && "Expected decision: " + decisionDate].filter(Boolean).join(" ");
    const item: DealWorkItem = { id: crypto.randomUUID(), created: new Date().toISOString(),
      rep: deal.rep, dealId: deal.id, client: deal.client, type: noteType, note: text, action: nextAction.trim()
 };
    try { writeDealWork(item); }
    catch { setFeedback("Unable to save in this browser. Your note is still here."); return false; }
    setNote(""); setNextAction(""); setTimeframeReason(""); setDecisionDate("");
    return true;
  }
  function addNote() {
    if (ready && record()) setFeedback("Saved to Deal Activity.");
  }
  const [assignmentHistory, setAssignmentHistory] = useState<DealNote[]>([]);
  useEffect(() => {
    const formatDate = new Intl.DateTimeFormat("en-AU", {
      timeZone: "Australia/Sydney", dateStyle: "medium", timeStyle: "short",
    });
    const relevant = loadReactivationEvents().filter((event) =>
      event.record.kind === "Deal" && event.resultId === deal.id && (management || event.assignedTo === deal.rep),
    );
    setAssignmentHistory(relevant.map((event, index) => ({
      id: -1 - index,
      when: formatDate.format(new Date(event.at)),
      type: event.action === "New Deal" ? "Follow-up deal" : event.action === "Reopen" ? "Deal reopened" : "Deal reassigned",
      text: `Previous deal stage: ${event.record.stage}`,
      next: event.note,
      private: false,
    })));
  }, [deal.id, deal.rep, management]);
  const changes = saved.filter(item => !management || item.type !== "Private Rep Note").flatMap(item => (item.changes || []).map((change, index) => ({id:item.id + "-" + index, at:change.at, when:new Date(change.at).toLocaleString("en-AU"), type:change.done ? "Task completed" : "Task reopened", text:item.action, next:"", private:item.type === "Private Rep Note"})));
  const recent = [...entries.filter(entry => "at" in entry), ...changes].sort((a,b) => b.at.localeCompare(a.at));
  const activityEntries = [...recent, ...assignmentHistory, ...entries.filter((entry) => typeof entry.id === "number")];
  return <section className={styles.dealSpace}>
    {deal.managerApproval && <div className={styles.managerApproval}><strong>SALES MANAGER APPROVAL REQUESTED</strong><span>No Response cannot be closed by the rep. Management must review the contact history and contact the client.</span></div>}
    <div className={styles.dealSpaceGrid}><aside className={styles.clientSnapshot}><header><span>CLIENT SNAPSHOT</span><h3>{deal.client}</h3></header><dl><div><dt>Location</dt><dd>{deal.location}</dd></div><div><dt>Project</dt><dd>{deal.system}</dd></div><div><dt>Assessment</dt><dd>{deal.assessmentType}</dd></div><div><dt>Proposal</dt><dd>{deal.proposal} · {deal.signal}</dd></div>{!management && <div><dt>Estimated Comms</dt><dd className={styles.commissionAmount}>{money.format(deal.comms)}</dd></div>}</dl></aside>
      <section className={styles.noteComposer}><header><span>ADD DEAL NOTE</span><h3>Record what happened and what happens next.</h3></header><div className={styles.noteFields}><label><span>Note Type</span><select value={noteType} onChange={(event) => setNoteType(event.target.value)}>{noteTypes.map((item) => <option key={item}>{item}</option>)}</select></label><label><span>Next Action</span><input value={nextAction} onChange={(event) => setNextAction(event.target.value)} placeholder="One clear action—who will do what?" /></label><label className={styles.noteText}><span>{noteType === "Private Rep Note" ? "Private note" : "Deal Note"}</span><textarea value={note} onChange={(event) => setNote(event.target.value)} placeholder="Keep it factual, short and useful for the next conversation." /></label>{timeframe && <><label><span>Timeframe Reason</span><input value={timeframeReason} onChange={(event) => setTimeframeReason(event.target.value)} placeholder="Why is the client waiting?" /></label><label><span>Expected Decision Date</span><input type="date" value={decisionDate} onChange={(event) => setDecisionDate(event.target.value)} /></label></>}</div><button className={styles.addDealNote} disabled={!ready} onClick={addNote}>Add to Deal Activity</button>
        <button type="button" className={styles.scheduleButton} onClick={() => openDashboard("calendar")}>Add to Calendar</button>
        <button type="button" className={styles.scheduleButton} onClick={() => openDashboard("reminders")}>Set Reminder</button>
        {!management && <button type="button" className={styles.scheduleButton} onClick={() => openDashboard("notes")}>Open Dashboard Notes</button>}
        {feedback && <p role="status">{feedback}</p>}</section>
    </div>
    <section className={styles.dealActivity} aria-labelledby="deal-log-heading"><header><h3 id="deal-log-heading" title="Full history · latest to oldest">Deal Activity Log <span>({activityEntries.length} {activityEntries.length === 1 ? "event" : "events"})</span></h3></header>{activityEntries.map((entry) => <article key={entry.id}><time>{entry.when}</time><span>{entry.type}</span><p>{entry.text}</p></article>)}</section>
  </section>;
}

function Assessment({ deal, deals, onSelect, management, onNavigate, admitSelection }: {
  deal: Deal;
  deals: Deal[];
  onSelect: (deal: Deal) => void;
  management: boolean;
  onNavigate: (page: DealPage) => void;
  admitSelection: ReturnType<typeof useReviewAdmission>["open"];
}) {
  const categories:AssessmentType[] = ["Residential", "New Build - Residential", "SME - Commercial", "Retail - Commercial"];
  const [category, setCategory] = useState<AssessmentType>(deal.assessmentType);
  const [profiles, setProfiles] = useState<FoundationProfile[]>([]);
  useEffect(() => {
    const refresh = () => setProfiles(readSavedProfiles<FoundationProfile>());
    const onStorage = (event: StorageEvent) => {
      if (!event.key || event.key === clientProfileStorageKey) refresh();
    };
    refresh();
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);
  const selectedClient = resolveFoundation(deal, profiles);
  const [systemType, setSystemType] = useState(deal.system.includes("Battery") && deal.system.includes("PV") ? "PV + Battery" : deal.system.includes("Battery") ? "Battery Only" : "PV Only");
  const [billFrequency, setBillFrequency] = useState<"Monthly"|"Quarterly">("Quarterly");
  const supplyAddress = selectedClient.address;
  const legalName = selectedClient.client;
  const nmi = selectedClient.nmi ?? "";
  const [billDays, setBillDays] = useState("");
  const [currentBill, setCurrentBill] = useState("");
  const [importedKwh, setImportedKwh] = useState("");
  const [usageCharges, setUsageCharges] = useState("");
  const [supplyCharge, setSupplyCharge] = useState("");
  const [selfConsumption, setSelfConsumption] = useState("");
  const [systemPerformance, setSystemPerformance] = useState("");
  const [existingSolar, setExistingSolar] = useState<""|"Yes"|"No">("");
  const [existingSolarSize, setExistingSolarSize] = useState("");
  const [existingSolarAction, setExistingSolarAction] = useState<""|"Keep"|"Remove">("");
  const [existingSolarCondition, setExistingSolarCondition] = useState<""|"Working"|"Not Working">("");
  const [estimatedExistingProduction, setEstimatedExistingProduction] = useState("");
  const [netExport, setNetExport] = useState("");
  const [exportRate] = useState("0.04");
  const [reservedInput, setReservedInput] = useState("");
  const [azimuth, setAzimuth] = useState("");
  const [standardRate, setStandardRate] = useState("");
  const [generated, setGenerated] = useState(false);
  const [differencesResolved, setDifferencesResolved] = useState(false);
  const [overrideReason, setOverrideReason] = useState("");

  const provider = selectedClient.gridProvider || gridProviderForNmi(nmi);
  const addressChanged = supplyAddress.trim().toLowerCase() !== selectedClient.address.trim().toLowerCase();
  const nameChanged = legalName.trim().toLowerCase() !== selectedClient.client.trim().toLowerCase();
  const evidenceIssues = [addressChanged ? "Location differs from the Deal record." : "", nameChanged ? "Name differs from the Client Profile." : ""].filter(Boolean);
  const attentionRequired = evidenceIssues.length > 0 && !differencesResolved;
  const hasPv = systemType.includes("PV");
  const hasBattery = systemType.includes("Battery");
  const removingSolar = existingSolar === "Yes" && existingSolarAction === "Remove";
  const averageUsageRate = calculateAverageUsageRate({ usageCharges:Number(usageCharges || 0), importedKwh:Number(importedKwh || 0) });
  const fullSiteUsage = calculateFullSiteUsage({ gridImportKwh:Number(importedKwh || 0), estimatedSolarProductionKwh:Number(estimatedExistingProduction || 0), netExportKwh:Number(netExport || 0), removeExistingSolar:removingSolar });
  const baseComplete = Boolean(category && systemType && supplyAddress.trim() && legalName.trim() && nmi.trim() && provider !== "Awaiting verified NMI prefix" && Number(billDays) > 0 && Number(currentBill) > 0 && Number(importedKwh) > 0 && Number(usageCharges) > 0 && Number(supplyCharge) >= 0 && existingSolar && azimuth !== "" && Number(standardRate) > 0);
  const pvComplete = !hasPv || (Number(selfConsumption) >= 0 && Number(selfConsumption) <= 100 && selfConsumption !== "" && Number(systemPerformance) > 0 && Number(systemPerformance) <= 100);
  const existingComplete = existingSolar === "No" || Boolean(Number(existingSolarSize) > 0 && existingSolarAction && existingSolarCondition && (!removingSolar || (Number(estimatedExistingProduction) > 0 && Number(netExport) >= 0)));
  const ready = baseComplete && pvComplete && existingComplete && !attentionRequired;
  const selectClient = (clientId:string) => {
    const nextDeal = deals.find((item) => item.id === clientId);
    if (nextDeal) void admitSelection(() => onSelect(nextDeal));
  };

  return <>
    <header className={styles.hero}>
      <div><span>SITE ASSESSMENT</span><h1>{deal.client}</h1>
        <p>{supplyAddress || "Site address missing from Client Profile"}</p>
        <p>{deal.id} · {systemType} · {deal.stage}{deal.relatedDealId && ` · Previous deal ${deal.relatedDealId}`}</p>
        <p><b>One deal = one site / project.</b> A second address, dwelling or granny flat requires a separate Deal.</p>
      </div>
      <div className={styles.assessmentHeaderActions}>
        <strong className={styles.assessmentStatus} role="status">{ready ? "Ready to generate" : "Inputs required"}</strong>
        <Link href={management ? "/proposal-templates?view=management" : "/proposal-templates"} className={styles.reportPreviewLink} target="_blank" rel="noopener" title="Opens in a new tab">Proposal Templates</Link>
      </div>
    </header>
    <section className={styles.assessmentV2}>
    <div className={styles.assessmentTypeSelect}>
      <label><span>Assessment Type</span><select value={category} onChange={(event) => setCategory(event.target.value as AssessmentType)}>{categories.map((item) => <option key={item}>{item}</option>)}</select></label>
      <label><span>System Type</span><select value={systemType} onChange={(event) => setSystemType(event.target.value)}><option>PV Only</option><option>Battery Only</option><option>PV + Battery</option></select></label>
      <label><span>Existing Solar?</span><select value={existingSolar} onChange={(event) => setExistingSolar(event.target.value as ""|"Yes"|"No")}><option value="">Select</option><option>Yes</option><option>No</option></select></label>
    </div>

    <div className={styles.assessmentFoundation}>
      <section className={`${styles.assessmentEvidence} ${styles.uploadPanel}`}><header className={styles.dataUploadHeader}><span>1 · DATA UPLOAD</span><h3>Assessment evidence</h3></header><div className={styles.uploadPair}><label className={styles.uploadBox}><strong>Electricity Bill</strong><span>Billing, usage, NMI and tariff evidence.</span><input type="file" accept=".pdf,image/*" /></label><label className={styles.uploadBox}><strong>Interval Data</strong><span>CSV, spreadsheet or PDF usage profile.</span><input type="file" accept=".csv,.xlsx,.xls,.pdf" /></label><label className={styles.uploadBox}><strong>Meter Board</strong><span>Upload clear meter and switchboard images.</span><input type="file" accept="image/*,.pdf" multiple /></label><label className={styles.uploadBox}><strong>Site Plans</strong><span>Upload plans relevant to layout and assessment.</span><input type="file" accept="image/*,.pdf" multiple /></label></div>{attentionRequired && <div className={styles.repAlert}><strong>ATTENTION REQUIRED · CANNOT GENERATE</strong>{evidenceIssues.map((item) => <span key={item}>{item}</span>)}<button onClick={() => setDifferencesResolved(true)}>Update Deal & Client Profile</button>{management && <div className={styles.overrideControl}><input value={overrideReason} onChange={(event) => setOverrideReason(event.target.value)} placeholder="Management override reason" /><button disabled={!overrideReason.trim()} onClick={() => setDifferencesResolved(true)}>Management Override</button></div>}</div>}</section>

      <section className={styles.assessmentInputs}><header><span>2 · SITE SPECIFICS</span><h3>Site Specifics - Crunch Time</h3></header>
        <details className={styles.savedSite}><summary>Saved site details{!nmi.trim() && " · NMI missing"}</summary>
          <dl>{Object.entries({"NMI":nmi,"Grid provider":selectedClient.gridProvider,"Phase type":selectedClient.phaseType,"Building height":selectedClient.height}).map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value || "Not recorded"}</dd></div>)}</dl>
          <label>Switch deal <select value={deal.id} onChange={event => selectClient(event.target.value)}>{deals.map(item => <option key={item.id} value={item.id}>{item.client} · {item.id}</option>)}</select></label>
        </details><div className={styles.inputTabs}><div><span>Bill Frequency</span>{(["Monthly","Quarterly"] as const).map((item) => <button key={item} aria-pressed={billFrequency === item} className={billFrequency === item ? styles.inputTabActive : ""} onClick={() => setBillFrequency(item)}>{item}</button>)}</div></div><div className={styles.assessmentInputGrid}><label><span>Bill Period Days</span><input type="number" min="1" value={billDays} onChange={(event) => setBillDays(event.target.value)} /></label><label><span>Current Bill Amount ($)</span><input type="number" min="0" value={currentBill} onChange={(event) => setCurrentBill(event.target.value)} /></label><label><span>Grid Import Usage (kWh)</span><input type="number" min="0" value={importedKwh} onChange={(event) => setImportedKwh(event.target.value)} /></label><label><span>Total Usage Charges ($)</span><input type="number" min="0" value={usageCharges} onChange={(event) => setUsageCharges(event.target.value)} /></label><label><span>Supply Charge ($/day)</span><input type="number" min="0" step="0.001" value={supplyCharge} onChange={(event) => setSupplyCharge(event.target.value)} /></label><label className={styles.calculatedField}><span>Calculated Usage Rate</span><strong>{averageUsageRate === null ? "Awaiting bill values" : `$${averageUsageRate.toFixed(4)} / kWh`}</strong><small>Usage charges ÷ imported kWh. Supply charge remains separate.</small></label>{hasPv && <><label><span>Self Consumption (%)</span><input type="number" min="0" max="100" value={selfConsumption} onChange={(event) => setSelfConsumption(event.target.value)} /></label><label><span>System Performance (%)</span><input type="number" min="0" max="100" value={systemPerformance} onChange={(event) => setSystemPerformance(event.target.value)} /></label></>}{hasBattery && <label className={styles.calculatedField}><span>Battery Overflow Export Credit</span><strong>$0.04 / kWh</strong><small>Applied only after battery demand is full and excess energy exports.</small></label>}<label><span>Reserved Input</span><input value={reservedInput} onChange={(event) => setReservedInput(event.target.value)} placeholder="Reserved for the next approved assessment field" /></label></div></section>
    </div>

    {existingSolar === "Yes" && <section className={styles.existingSolarSection}><header><div><span>3 · EXISTING SOLAR</span><h3>Reconstruct the site’s real usage when required.</h3></div></header><div className={styles.existingSolarGrid}><label><span>Existing Solar Size (kW)</span><input type="number" min="0" step="0.1" value={existingSolarSize} onChange={(event) => setExistingSolarSize(event.target.value)} /></label><label><span>Keep or Remove</span><select value={existingSolarAction} onChange={(event) => setExistingSolarAction(event.target.value as ""|"Keep"|"Remove")}><option value="">Select</option><option>Keep</option><option>Remove</option></select></label><label><span>Working?</span><select value={existingSolarCondition} onChange={(event) => setExistingSolarCondition(event.target.value as ""|"Working"|"Not Working")}><option value="">Select</option><option>Working</option><option>Not Working</option></select></label>{removingSolar && <><label><span>Estimated Solar Production (kWh)</span><input type="number" min="0" value={estimatedExistingProduction} onChange={(event) => setEstimatedExistingProduction(event.target.value)} placeholder="From approved production model" /></label><label><span>Net Export (kWh)</span><input type="number" min="0" value={netExport} onChange={(event) => setNetExport(event.target.value)} /></label><article className={styles.usageRebuild}><span>RECONSTRUCTED FULL SITE USAGE</span><strong>{fullSiteUsage.toLocaleString("en-AU")} kWh</strong><small>(Estimated solar production − net export) + current grid import</small></article></>}</div></section>}

    <section className={styles.assumptionSection}><header><div><span>{existingSolar === "Yes" ? "4" : "3"} · ASSESSMENT SETTINGS</span><h3>Azimuth for Assessment & Standard Rate</h3></div><b>10 & 20 YEAR MODEL</b></header><div className={styles.assessmentSettingGrid}><label><span>Azimuth for Assessment (°)</span><input type="number" min="0" max="359" value={azimuth} onChange={(event) => setAzimuth(event.target.value)} placeholder="Enter verified azimuth" /></label><label><span>Standard Rate ($/kWh)</span><input type="number" min="0" step="0.0001" value={standardRate} onChange={(event) => setStandardRate(event.target.value)} placeholder="Enter approved standard rate" /></label></div><div className={styles.assumptionCards}><article><span>Electricity Inflation</span><strong>4.0% yearly</strong></article><article><span>Panel Degradation</span><strong>1.0% year 1</strong><small>0.4% yearly from year 2</small></article><article><span>Export Credit</span><strong>$0.04 / kWh</strong><small>Overflow only</small></article><article><span>Projection Horizons</span><strong>10 & 20 years</strong><small>Generated from verified inputs</small></article></div><aside className={styles.siteDisclaimer}><strong>{category} · REPORT DISCLAIMER</strong><p>{assessmentDisclaimerFor(category)}</p><span>Embedded on every generated image for this assessment type.</span></aside><div className={styles.projectionShell}><span>REPORT OUTPUTS RESERVED</span>{[10,20].map((year) => <article key={year}><b>{year} Years</b><span>Current Bill</span><span>With Solar</span><span>Total Savings</span><strong>Generated report follows after template approval</strong></article>)}</div></section>

    <footer className={styles.assessmentGenerate}><div><strong>{ready ? "ASSESSMENT INPUTS COMPLETE" : "COMPLETE ALL REQUIRED INPUTS"}</strong><span>Generate validates and stores the inputs. It does not promise exact savings until the report model and output template are approved.</span></div><Link className={styles.reportPreviewLink} href="/deals/report-gallery">Open Report Gallery</Link><button disabled={!ready} onClick={() => setGenerated(true)}>Generate Assessment</button>{generated && <b>INPUT MODEL GENERATED</b>}<button className={styles.secondaryAction} onClick={() => onNavigate("space")}>Return to Deal Space</button></footer>
  </section></>;
}

function LegacyAssessment({ deal, management, onNavigate }: { deal:Deal; management:boolean; onNavigate:(page:DealPage)=>void }) {
  const [type, setType] = useState<"Residential"|"Commercial"|"New Build">(deal.assessmentType === "Residential" ? "Residential" : "Commercial");
  const [period, setPeriod] = useState("Quarterly");
  const [supplyAddress, setSupplyAddress] = useState(deal.address);
  const [legalName, setLegalName] = useState(deal.client);
  const [nmi, setNmi] = useState("");
  const [existingSolar, setExistingSolar] = useState("Not confirmed");
  const [connection, setConnection] = useState("Not selected");
  const [removingSolar, setRemovingSolar] = useState("No");
  const [solarSize, setSolarSize] = useState("");
  const [incentive, setIncentive] = useState("Not identified");
  const [averageRate, setAverageRate] = useState("");
  const [saved, setSaved] = useState(false);
  const [differencesResolved, setDifferencesResolved] = useState(false);
  const [overrideReason, setOverrideReason] = useState("");
  const provider = gridProviderForNmi(nmi);
  const addressChanged = supplyAddress.trim().toLowerCase() !== deal.address.trim().toLowerCase();
  const nameChanged = legalName.trim().toLowerCase() !== deal.client.trim().toLowerCase();
  const connectionMismatch = existingSolar === "Yes" && connection !== "Existing Connection";
  const solarInputRequired = existingSolar === "Yes" && removingSolar === "Yes";
  const evidenceIssues = [addressChanged ? "Supply Address differs from the Deal record." : "", nameChanged ? "Legal Account Name differs from the Client Profile." : "", connectionMismatch ? "Solar export is present. Grid Connection must be Existing Connection." : ""].filter(Boolean);
  const evidenceComplete = Boolean(supplyAddress.trim() && legalName.trim() && nmi.trim() && provider !== "Awaiting verified NMI prefix");
  const attentionRequired = evidenceIssues.length > 0 && !differencesResolved;
  const verified = Boolean(evidenceComplete && !attentionRequired && (!solarInputRequired || Number(solarSize) > 0));

  return <section className={styles.assessmentPage}><header className={styles.sectionTitle}><div><span>PROJECT ASSESSMENT · MANDATORY</span><h2>Understand the site before choosing the system.</h2><p>AI extracts and explains the evidence. Approved system rules validate the assessment. The rep verifies every finding.</p></div><b>{verified ? "READY FOR REVIEW" : "EVIDENCE REQUIRED"}</b></header>
    <aside className={styles.hardRule}><strong>ONE DEAL = ONE SITE / PROJECT</strong><span>A second site, dwelling or granny flat requires a separate Deal. No exceptions.</span></aside>
    <nav className={styles.assessmentTypes} aria-label="Assessment type">{(["Residential","Commercial","New Build"] as const).map((item) => <button key={item} onClick={() => setType(item)} className={type === item ? styles.selectedType : ""}><span>{item}</span><small>{item === "New Build" ? "Plans-led assessment" : "Bill and site evidence"}</small></button>)}</nav>
    <div className={styles.assessmentGrid}><section className={styles.evidencePanel}><header><span>1 · EVIDENCE</span><h3>{type} files</h3></header><label className={styles.uploadBox}><strong>{type === "New Build" ? "Upload house plans" : "Upload electricity bill"}</strong><span>{type === "New Build" ? "House plans are required. Bill and meter evidence may be waived for a genuine new connection." : "AI will read the bill; the rep must verify the extracted information."}</span><input type="file" accept=".pdf,image/*" /></label>{type === "Residential" && <label className={styles.uploadBox}><strong>Upload Interval Data</strong><span>Attach the distributor interval-data file when available for a more accurate usage assessment.</span><input type="file" accept=".csv,.xlsx,.xls,.pdf" /></label>}<label className={styles.uploadBox}><strong>{type === "New Build" ? "Upload supporting site design" : "Upload meter images"}</strong><span>Files remain linked to this Deal and its Client Activity Log.</span><input type="file" accept=".pdf,image/*" multiple /></label><div className={styles.aiCard}><b>AI ASSISTANCE</b><span>Extract bill dates, supply address, legal name, NMI, rates, usage, solar export and incentives.</span><small>AI cannot approve the assessment or invent missing values.</small></div></section>
      <section className={styles.verifyPanel}><header><span>2 · VERIFY DETAILS</span><h3>Only show evidence that needs attention.</h3></header><div className={styles.formGrid}><label><span>Billing Period</span><select value={period} onChange={(event) => setPeriod(event.target.value)}><option>Monthly</option><option>Quarterly</option></select></label><label><span>Supply Address</span><input value={supplyAddress} onChange={(event) => { setSupplyAddress(event.target.value); setDifferencesResolved(false); }} /></label><label><span>Legal Account Name</span><input value={legalName} onChange={(event) => { setLegalName(event.target.value); setDifferencesResolved(false); }} /></label><label><span>NMI</span><input value={nmi} onChange={(event) => { setNmi(event.target.value.replace(/\s/g, "")); setDifferencesResolved(false); }} placeholder="Enter verified NMI" /></label><label><span>Grid Provider</span><input value={provider} readOnly /></label><label><span>Grid Connection</span><select value={connection} onChange={(event) => { setConnection(event.target.value); setDifferencesResolved(false); }}><option>Not selected</option><option>New Connection</option><option>Existing Connection</option><option>Upgrade Connection</option></select></label></div>{attentionRequired && <div className={styles.repAlert}><strong>ATTENTION REQUIRED · CANNOT CONTINUE</strong>{evidenceIssues.map((issue) => <span key={issue}>{issue}</span>)}<button onClick={() => setDifferencesResolved(true)}>Update Deal & Client Profile</button>{management && evidenceComplete && <div className={styles.overrideControl}><input value={overrideReason} onChange={(event) => setOverrideReason(event.target.value)} placeholder="Management override reason" /><button disabled={!overrideReason.trim()} onClick={() => setDifferencesResolved(true)}>Management Override</button></div>}</div>}{evidenceIssues.length > 0 && differencesResolved && <div className={styles.resolvedEvidence}><strong>EVIDENCE DIFFERENCE RESOLVED</strong><span>The corrected record will be saved with an Activity Log event.</span></div>}</section>
    </div>
    <section className={styles.usagePanel}><header><div><span>3 · USAGE & RATES</span><h3>Build the verified picture behind the bill.</h3></div><b>{period.toUpperCase()} VIEW</b></header><div className={styles.formGrid}><label><span>Existing Solar Identified</span><select value={existingSolar} onChange={(event) => setExistingSolar(event.target.value)}><option>Not confirmed</option><option>Yes</option><option>No</option></select></label><label><span>Removing Existing Solar</span><select value={removingSolar} onChange={(event) => setRemovingSolar(event.target.value)} disabled={existingSolar !== "Yes"}><option>No</option><option>Yes</option></select></label>{solarInputRequired && <label><span>Existing Solar System Size (kW)</span><input type="number" min="0" step="0.1" value={solarSize} onChange={(event) => setSolarSize(event.target.value)} placeholder="Rep must verify" /></label>}<label><span>Average Usage Rate ($/kWh)</span><input type="number" min="0" step="0.001" value={averageRate} onChange={(event) => setAverageRate(event.target.value)} placeholder="AI average · rep verifies" /></label><label><span>Government Incentive on Bill</span><select value={incentive} onChange={(event) => setIncentive(event.target.value)}><option>Not identified</option><option>NSW Government incentive identified</option><option>No incentive identified</option></select></label></div><div className={styles.ruleNotes}><article><b>EXISTING SOLAR</b><span>When the existing system is being removed, the verified system size is required so production and export can support an indicative household-usage estimate.</span></article><article><b>REBATE TREATMENT</b><span>Assess the full bill before government incentives, then show the incentive separately so the client understands its effect.</span></article><article><b>PAYBACK DATA</b><span>Keep precise verified values internally for the later payback calculation. Do not promise exact savings from a credit bill.</span></article></div></section>
    <section className={styles.reportPreview}><header><div><span>4 · CLIENT ASSESSMENT</span><h3>Image and PDF-ready summary</h3></div><div><button disabled={!verified}>Generate Image</button><button disabled={!verified}>Download PDF</button></div></header><div className={styles.reportBody}><article className={styles.billSummary}><span>BILL SUMMARY</span><h4>{legalName || "Legal account name pending"}</h4><p>{supplyAddress || "Supply address pending"}</p><div><b>Total Bill</b><strong>Awaiting verified bill data</strong><b>Yearly Usage</b><strong>Awaiting verified bill data</strong><b>Billing View</b><strong>{period}</strong><b>Government Incentive</b><strong>{incentive}</strong></div></article><article className={styles.usageTable}><span>MONTH / QUARTER REVIEW</span><div><b>Period</b><b>Bill Amount</b><b>Site With Solar</b><b>Savings</b></div><div><span>Uploaded period</span><span>Awaiting extraction</span><span>{existingSolar === "Yes" ? "Majority Bill Covered" : "Not identified"}</span><span>Assessment pending</span></div><div><span>Other periods</span><span>Estimated when source bill is unavailable</span><span>Use the same clear wording</span><span>Indicative only</span></div></article><article className={styles.graphPreview}><span>USAGE & SOLAR PRODUCTION</span><div><i style={{ width:"68%" }} /><small>Current daily usage · awaiting verified scale</small></div><div><i style={{ width:"46%" }} /><small>Solar production · awaiting verified scale</small></div><p>No system-size recommendation appears in this client summary.</p></article><article className={styles.analysisSummary}><span>GENERAL FINDINGS</span><p>The final summary will explain the billing pattern, existing solar effect and government incentive in clear general language without recommending a system size.</p><small>Indicative assessment only. Results depend on complete and accurate bills, meter evidence, site conditions, tariff changes, weather, household behaviour and approved system design. Actual savings, generation and payback cannot be guaranteed.</small></article></div></section>
    <footer className={styles.stageActions}><button onClick={() => setSaved(true)}>Save Assessment Findings</button><button disabled={!verified} onClick={() => onNavigate("proposal")}>Continue to Proposal →</button>{saved && <span>Assessment findings saved to the Deal. Production will create an Activity Log event.</span>}</footer>
  </section>;
}

type ProposalOption = { id:number; selected:boolean; configuration:string; price:string; revisions:number; locked:boolean; managerReview:boolean };

function Proposal({ deal, onNavigate, onGenerate }: { deal:Deal; onNavigate:(page:DealPage)=>void; onGenerate:(proposal:ProposalReviewData)=>void }) {
  const startingTemplate = deal.assessmentType === "New Build - Residential" ? proposalTemplates[1] : deal.assessmentType === "SME - Commercial" ? proposalTemplates[2] : deal.assessmentType === "Retail - Commercial" ? proposalTemplates[3] : proposalTemplates[0];
  const [systemType, setSystemType] = useState(deal.system);
  const [options, setOptions] = useState<ProposalOption[]>(Array.from({ length:4 }, (_, index) => ({ id:index + 1, selected:index === 0, configuration:index === 0 ? `${deal.system} · Current working option` : "", price:index === 0 ? String(deal.value) : "", revisions:0, locked:false, managerReview:false })));
  const [clientRequest, setClientRequest] = useState("");
  const [assessmentReason, setAssessmentReason] = useState("");
  const [clientType, setClientType] = useState("");
  const [decisionMaker, setDecisionMaker] = useState("");
  const [template, setTemplate] = useState(startingTemplate.id);
  const [proposalView, setProposalView] = useState(startingTemplate.views[0].id);
  const [selectedAssessmentPages, setSelectedAssessmentPages] = useState<string[]>(startingTemplate.defaultAssessmentPages);
  const selectedOptions = options.filter((option) => option.selected);
  const updateOption = (id:number, patch:Partial<ProposalOption>) => setOptions((current) => current.map((option) => option.id === id ? { ...option, ...patch } : option));
  const toggleOption = (id:number) => setOptions((current) => {
    const selectedCount = current.filter((option) => option.selected).length;
    return current.map((option) => option.id !== id ? option : option.selected ? { ...option, selected:false, locked:false } : selectedCount < 4 ? { ...option, selected:true } : option);
  });
  const saveRevision = (option:ProposalOption) => {
    if (!option.configuration.trim() || !(Number(option.price) > 0) || option.locked || option.managerReview) return;
    const revisions = option.revisions + 1;
    updateOption(option.id, { revisions, locked:revisions >= 4, managerReview:revisions >= 4 });
  };
  const lockOption = (option:ProposalOption) => {
    if (option.configuration.trim() && Number(option.price) > 0 && !option.managerReview) updateOption(option.id, { locked:true });
  };
  const understandingComplete = clientRequest.trim().length > 0 && assessmentReason.trim().length > 0 && Boolean(clientType && decisionMaker && template);
  const selectionComplete = selectedOptions.length > 0 && selectedOptions.length <= 4 && selectedOptions.every((option) => option.locked && !option.managerReview);
  const ready = understandingComplete && selectionComplete;
  const visibleProductGroups = [systemType.includes("PV") ? "PV" : "", systemType.includes("Battery") ? "Battery" : "", systemType.includes("Cabinet") ? "Cabinet" : "", systemType.includes("EV") ? "EV Charger" : ""].filter(Boolean);
  const visibleProducts = `${visibleProductGroups.join(" + ")} approved products and packages only`;

  return <section className={styles.proposalPage}><header className={styles.sectionTitle}><div><span>PROPOSAL GENERATION</span><h2>Think first. Build the right proposal second.</h2><p>Build up to four proposal options. Every option keeps its own system, price history and lock.</p></div><b>{ready ? "READY TO GENERATE" : "WORKING DRAFT"}</b></header>
    <aside className={styles.proposalGuidance}><strong>TAKE A MOMENT</strong><span>The proposal should show that you understood the client, assessed the project and chose each option for a reason—not simply that you found a price.</span></aside>
    <section className={styles.systemSelector}><div><span>1 · SELECT SYSTEM TYPE</span><h3>{deal.client}</h3><p>{visibleProducts}</p></div><label><span>System Type</span><select value={systemType} onChange={(event) => { setSystemType(event.target.value); setOptions((current) => current.map((option) => ({ ...option, configuration:"", price:"", revisions:0, locked:false, managerReview:false }))); }}><option>PV Only</option><option>Battery Only</option><option>PV + Battery</option><option>PV + EV</option><option>Battery + EV</option><option>Cabinet Only</option><option>Cabinet + PV</option><option>Cabinet + EV</option><option>PV + Battery + EV</option><option>Cabinet + PV + EV</option></select></label><Link href="/">Open Approved Pricing</Link></section>
    <section className={styles.optionSection}><header><div><span>2 · BUILD PROPOSAL OPTIONS</span><h3>Build and select up to four client options</h3></div><b>{selectedOptions.length} / 4 SELECTED</b></header><div className={styles.optionGrid}>{options.map((option) => <article key={option.id} className={`${styles.optionCard} ${option.selected ? styles.optionSelected : ""} ${option.managerReview ? styles.optionEscalated : ""}`}><header><label><input type="checkbox" checked={option.selected} onChange={() => toggleOption(option.id)} /><strong>OPTION {option.id}</strong></label><span>{option.managerReview ? "MANAGER APPROVAL" : option.locked ? "PRICE LOCKED" : `${option.revisions} / 4 REVISIONS`}</span></header><label><span>Selected System / Package</span><input value={option.configuration} onChange={(event) => updateOption(option.id, { configuration:event.target.value, locked:false })} disabled={!option.selected || option.managerReview} placeholder={`Choose approved ${systemType} option`} /></label><label><span>Proposal Price</span><div className={styles.proposalPriceInput}><b>$</b><input type="number" min="0" value={option.price} onChange={(event) => updateOption(option.id, { price:event.target.value, locked:false })} disabled={!option.selected || option.managerReview} placeholder="Approved price" /></div></label><div className={styles.optionActions}><button type="button" disabled={!option.selected || option.locked || option.managerReview || !option.configuration.trim() || !(Number(option.price) > 0)} onClick={() => saveRevision(option)}>Save Price Revision</button><button type="button" disabled={!option.selected || option.locked || option.managerReview || !option.configuration.trim() || !(Number(option.price) > 0)} onClick={() => lockOption(option)}>Lock Price</button></div><small>{option.managerReview ? "Four price revisions used. This option is locked and routed to the Sales Manager." : option.locked ? `Locked at ${money.format(Number(option.price))}. Unlocking requires a new controlled revision.` : "The production system counts a revision only after a changed price is successfully saved."}</small></article>)}</div><aside className={styles.revisionRule}><strong>PRICE REVISION AUTOMATION</strong><span>Each option allows four saved price revisions. The fourth revision locks that option and creates a Sales Manager approval task. Draft typing and cancelled changes do not count.</span></aside></section>
    <section className={styles.understandingSection}><header><div><span>3 · SHOW YOUR REASONING</span><h3>Confirm you understood the person and the project.</h3></div><b>{understandingComplete ? "COMPLETE" : "REQUIRED"}</b></header><div className={styles.understandingGrid}><label><span>What has the client asked for?</span><textarea value={clientRequest} onChange={(event) => setClientRequest(event.target.value)} placeholder="Summarise the client's priorities, concerns and requested outcome." /></label><label><span>Assessment Findings & Why These Options</span><textarea value={assessmentReason} onChange={(event) => setAssessmentReason(event.target.value)} placeholder="Explain the relevant findings and why these selected options suit the project." /></label><label><span>Client Type</span><select value={clientType} onChange={(event) => setClientType(event.target.value)}><option value="">Select the client's buying style</option><option>Price Focused</option><option>Quality Focused</option><option>Finance Focused</option><option>Technical / Detail Focused</option><option>Time Sensitive</option><option>Needs Education and Guidance</option><option>Premium / Long-Term Value</option><option>Other</option></select></label><label><span>Person You Are Dealing With</span><select value={decisionMaker} onChange={(event) => setDecisionMaker(event.target.value)}><option value="">Select their role in the decision</option><option>Homeowner / Sole Decision Maker</option><option>Joint Decision Makers</option><option>Family Representative</option><option>Business Owner / Director</option><option>Property or Facility Manager</option><option>Builder / Developer</option><option>Advisor / Influencer</option><option>Other</option></select></label><label><span>Proposal Template</span><select value={template} onChange={(event) => { const next = getProposalTemplate(event.target.value); setTemplate(next.id); setProposalView(next.views[0].id); setSelectedAssessmentPages(next.defaultAssessmentPages); }}>{proposalTemplates.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label><span>Proposal View</span><select value={proposalView} onChange={(event) => setProposalView(event.target.value)}>{getProposalTemplate(template).views.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label></div></section>
    <section className={styles.proposalAssessmentSelector}><header><div><span>4 · SELECT ASSESSMENT PAGES</span><h3>Attach the images that help this client decide.</h3><p>All approved assessment pages remain available. The selected template supplies the recommended starting set.</p></div><Link href="/proposal-templates">Preview Template Library</Link></header><div>{assessmentProposalPages.map((page) => <label key={page} className={selectedAssessmentPages.includes(page) ? styles.selectedAssessmentPage : ""}><input type="checkbox" checked={selectedAssessmentPages.includes(page)} onChange={() => setSelectedAssessmentPages((current) => current.includes(page) ? current.filter((item) => item !== page) : [...current, page])} /><span>{page}</span><b>{selectedAssessmentPages.includes(page) ? "INCLUDED" : "OPTIONAL"}</b></label>)}</div></section>
    <section className={styles.generateSection}><div><span>5 · GENERATE PROPOSAL</span><h3>{ready ? "Your proposal options are ready." : "Complete the thinking and lock every selected price."}</h3><p>{ready ? `${selectedOptions.length} selected option${selectedOptions.length === 1 ? "" : "s"} and ${selectedAssessmentPages.length} assessment page${selectedAssessmentPages.length === 1 ? "" : "s"} will populate View Proposal using the ${getProposalTemplate(template).name} · ${getProposalTemplate(template).views.find((item) => item.id === proposalView)?.name} view.` : "The system will not generate a proposal until the client summary, assessment reasoning, client type, decision role, template and selected price locks are complete."}</p></div><button disabled={!ready} onClick={() => { onGenerate({ systemType, template:getProposalTemplate(template).name, proposalView:getProposalTemplate(template).views.find((item) => item.id === proposalView)?.name ?? getProposalTemplate(template).views[0].name, clientType, decisionMaker, clientRequest, assessmentReason, assessmentPages:selectedAssessmentPages, options:selectedOptions.map((option) => ({ id:option.id, configuration:option.configuration, price:Number(option.price) })) }); onNavigate("review"); }}>Generate Proposal</button></section>
    <footer className={styles.stageActions}><button onClick={() => onNavigate("assessment")}>← Review Assessment</button><button onClick={() => onNavigate("workspace")}>Return to Deal</button></footer></section>;
}

function ViewProposal({ deal, proposal, onNavigate }: { deal:Deal; proposal:ProposalReviewData | null; onNavigate:(page:DealPage)=>void }) {
  const review = proposal ?? { systemType:deal.system, template:"Default Proposal", proposalView:"Balanced Default", clientType:"Client type appears after generation", decisionMaker:"Decision role appears after generation", clientRequest:"The verified client-request summary will appear here.", assessmentReason:"The rep's assessment findings and reason for each selected option will appear here.", assessmentPages:getProposalTemplate("default").defaultAssessmentPages, options:[{ id:1, configuration:`${deal.system} · Working option`, price:deal.value }] };
  const [activePage, setActivePage] = useState("Options");
  const selectedTemplate = getProposalTemplate(review.template);
  const proposalPages = [...selectedTemplate.corePages.slice(0, 3), ...review.assessmentPages, ...selectedTemplate.corePages.slice(3)];
  return <section className={styles.viewProposalPage}><header className={styles.sectionTitle}><div><span>VIEW PROPOSAL</span><h2>Review the client experience before sending.</h2><p>Check the story, option order, price and wording exactly as the client will receive it.</p></div><b>{proposal ? "GENERATED DRAFT" : "LAYOUT PREVIEW"}</b></header><div className={styles.proposalReviewLayout}><aside className={styles.proposalPageList}><header><span>PROPOSAL PAGES</span><strong>{review.template}</strong></header>{proposalPages.map((item, index) => <button key={item} className={activePage === item ? styles.activeProposalPage : ""} onClick={() => setActivePage(item)}><i>{index + 1}</i><span>{item}</span></button>)}<footer><b>CLIENT CONTEXT</b><span>{review.clientType}</span><span>{review.decisionMaker}</span></footer></aside><section className={styles.proposalCanvas}><header><div><span>YELLO ENERGY GROUP · {activePage.toUpperCase()}</span><h3>{deal.client}</h3><p>{deal.address}</p></div><b>{review.systemType}</b></header>{activePage === "Options" ? <><div className={styles.clientIntent}><article><span>WHAT YOU ASKED FOR</span><p>{review.clientRequest}</p></article><article><span>WHY THESE OPTIONS</span><p>{review.assessmentReason}</p></article></div><div className={styles.proposalOptions}>{review.options.map((option, index) => <article key={option.id} className={index === 0 ? styles.recommendedOption : ""}><span>{index === 0 ? "RECOMMENDED" : `OPTION ${index + 1}`}</span><h4>{option.configuration}</h4><strong>{money.format(option.price)}</strong><small>Approved proposal price · full detail follows in the generated document</small></article>)}</div></> : <div className={styles.pagePlaceholder}><span>{activePage.toUpperCase()}</span><h4>{activePage === "Cover" ? "A clearer energy path for your property." : `${activePage} content preview`}</h4><p>This page will populate from the approved client, assessment, product, pricing and template records. The rep reviews it here before sending.</p></div>}<footer><span>Draft proposal · not yet sent</span><b>Prepared for {deal.client}</b></footer></section><aside className={styles.reviewChecks}><header><span>FINAL REVIEW</span><h3>Before you send</h3></header>{["Client name and address", "Assessment findings", "Selected options", "Locked prices", "Product documents", "Terms and disclaimer"].map((item) => <label key={item}><input type="checkbox" /> {item}</label>)}<button disabled={!proposal}>Send Proposal</button><button onClick={() => onNavigate("proposal")}>Edit Proposal</button><small>{proposal ? "Sending will timestamp the version and start proposal engagement tracking." : "Generate the proposal first. This preview demonstrates the approved layout."}</small></aside></div></section>;
}

function SubmitOrder({ deal, onNavigate }: { deal:Deal; onNavigate:(page:DealPage)=>void }) {
  const checks = ["Verified signed contract", "Final products and quantities", "Approved price locked", "Required documents", "Applicable finance approval", "Rep declaration"];
  return <section className={styles.submitPage}><header className={styles.sectionTitle}><div><span>SUBMIT ORDER</span><h2>One final check before the handover.</h2><p>Submit Order uses the approved signed-sale record and never recreates contractual information.</p></div><b>FINAL GATE</b></header><div className={styles.submitGrid}><section><span>{deal.id}</span><h3>{deal.client}</h3><p>{deal.system} · {money.format(deal.value)}</p>{checks.map((check) => <label key={check}><input type="checkbox" /> {check}</label>)}</section><aside><strong>NOT READY YET</strong><p>Complete the signed-contract checks in Sale Submission. Any incomplete item must use Management Approval Submission and remain visible until resolved.</p><button onClick={() => onNavigate("review")}>Review Proposal</button><Link href="/sales-submission">Open Sale Submission</Link><button onClick={() => onNavigate("workspace")}>Return to Deal</button></aside></div></section>;
}

function ContactDetails({ deal }: { deal: Deal }) {
  const [open, setOpen] = useState<"phone" | "email" | null>(null);
  return <div className={styles.contactDetails} aria-label={`Contact details for ${deal.client}`}>
    <div>
      <button type="button" aria-label={`Phone number for ${deal.client}`} title="Phone number"
        aria-expanded={open === "phone"} onClick={() => setOpen(open === "phone" ? null : "phone")}>☎</button>
      <button type="button" aria-label={`Email address for ${deal.client}`} title="Email address"
        aria-expanded={open === "email"} onClick={() => setOpen(open === "email" ? null : "email")}>✉</button>
    </div>
    {open && <span role="status">{open === "phone" ? deal.phone || "No phone recorded" : deal.email || "No email recorded"}</span>}
  </div>;
}

function DealCard({ deal, management, open, onStageChange }: { deal:Deal; management:boolean; open:()=>void; onStageChange:(stage:DealStage)=>void }) {
  return <article className={`${styles.card} ${styles[deal.priority]}`}><button className={styles.cardOpen} onClick={open}><div><span>{deal.id}</span><b>{deal.priority.toUpperCase()}</b></div><h3>{deal.client}</h3><p>{deal.location}</p><small>{deal.next}</small><strong>{deal.due}</strong></button><label className={styles.statusSelect}><span>SET STATUS</span><select value={deal.stage} onChange={(event) => onStageChange(event.target.value as DealStage)}>{[...activeStages, ...parkedStages].map((stage) => <option key={stage}>{stage}</option>)}</select></label>{deal.managerApproval && <em className={styles.approvalFlag}>MANAGER APPROVAL SENT</em>}<footer><span>{deal.proposal}</span><span>{management ? deal.rep : `Est. ${money.format(deal.comms)}`}</span></footer></article>;
}
