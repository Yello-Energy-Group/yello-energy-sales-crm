"use client";

import { checkSalePrice, matchesProducts, moneyCents, requestDiscount, type PriceBasis, type PriceResult } from "@/lib/pricing/sale-price";
import { inventoryModel, proposalGroups, proposalProducts, type InventoryItem, type ProductSelections } from "@/lib/sale-inventory";
import { crmDateFormatter } from "@/lib/crm-date.mjs";
import { ClientRegisterBack } from "@/components/client-register-back";
import { CrmScrollArea } from "@/components/crm-scroll-area";
import { fitsRegisterPeriod, registerMonths, registerYears, sydneyRecordDate } from "@/lib/register-period";
import { CLIENT_TYPE_LABEL, LEAD_TYPE_LABEL, clientTypes, getLeadSourceType, type LeadSummary } from "@/lib/leads/lead-management";
import Image from "next/image";
import Link from "@/components/review-link";
import { useReviewAdmission } from "@/lib/hosting/browser-admission";
import { useEffect, useMemo, useRef, useState } from "react";
import { CrmSidebarNav } from "@/components/crm-sidebar-nav";
import { calculateAverageUsageRate, calculateFullSiteUsage } from "@/lib/assessment-calculations";
import { saleSubmissionHref } from "@/lib/client-register";
import { dealNurtureReasons, dealOutcomeFromStage, dealOutcomeStorageKey, dealStatusLabel, dealStatuses, dealStatusWithReason, type DealNurtureReason, type DealStatus } from "@/lib/deal-outcome";
import { assessmentProposalPages, getProposalTemplate, proposalTemplates } from "@/lib/proposal-templates";
import { hostedReview } from "@/lib/hosting/profile";
import { reserveRepNumber, stageCode } from "@/lib/leads/rep-numbering";
import { DealAttachments } from "./deal-attachments";
import { seedJackLocalDeals } from "@/lib/leads/jack-local-deals";
import { loadCreatedRepLeads, loadQualifiedLeads, loadRepWorkspace } from "@/lib/leads/rep-workspace-storage";
import { resolveFoundation, readSavedProfiles, clientProfileStorageKey, type FoundationProfile } from "@/lib/client-foundation";
import { type AssessmentType, type Deal, type DealStage } from "@/lib/preview-deals";
import { loadPreviewDeals, loadReactivationEvents, previewRepName } from "@/lib/reactivation";
import { dealWork, readDealDraft, writeDealWork, type DealWorkItem } from "@/lib/deal-reminders";
import styles from "./deals.module.css";
import prospectStyles from "../rep-leads/rep-leads.module.css";
import { LeadDetailsPopup } from "../rep-leads/lead-details";
import { ClientAssessment } from "./client-assessment";

type DealPage = "summary" | "queue" | "space" | "workspace" | "conversation" | "discovery" | "assessment" | "proposal" | "review" | "order";
type ProposalReviewData = { systemType:string; template:string; proposalView:string; clientType:string; decisionMaker:string; clientRequest:string; assessmentReason:string; assessmentPages:string[]; options:Array<{ id:number; configuration:string; products?:ReturnType<typeof proposalProducts>; price:number }> };

const money = new Intl.NumberFormat("en-AU", { style:"currency", currency:"AUD", maximumFractionDigits:0 });
const tabs: { key: DealPage; label: string; number: number }[] = [
  { key:"summary", label:"Deal Register", number:1 }, { key:"space", label:"Deal Space", number:2 },
  { key:"discovery", label:"Client Assessment", number:3 }, { key:"assessment", label:"Site Assessment", number:4 }, { key:"proposal", label:"Proposal Generation", number:5 }, { key:"review", label:"View Proposal", number:6 }, { key:"order", label:"Submit Order", number:7 },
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
const dealLogDay = crmDateFormatter({ timeZone: "Australia/Sydney", day: "numeric", month: "short", year: "numeric" });
const dealLogTime = crmDateFormatter({ dateStyle: "medium", timeStyle: "short", timeZone: "Australia/Sydney" });

function logDate(value?: string) {
  if (!value || !Number.isFinite(Date.parse(value))) return "—";
  const day = new Date(value);
  const date = dealLogDay.format(day);
  if (value.length === 10) return date;
  const time = day.toLocaleTimeString("en-AU", { timeZone:"Australia/Sydney", hour:"numeric", minute:"2-digit", hour12:true });
  return date + " " + time.replace(/\s/g,"").toUpperCase();
}

const allMonths = registerMonths.map(({ value }) => value);
type DealRegisterRow = Deal & { profile?: FoundationProfile; nextFollowUpAt?: string; leadSource?: string; leadRelationship?: ReturnType<typeof getLeadSourceType>; clientLead?: LeadSummary; originalLeadNotes?: string };
const emptySearch = { query: "", clientType: "", months: allMonths, year: "" };
const dealClientType = (deal: Deal) => deal.assessmentType.includes("Commercial") ? "Commercial" : "Residential";
const queuePreviewSize = 5;
function period(date?: string) {
  const [year = "", month = ""] = sydneyRecordDate(date).split("-");
  return { year, month };
}

function readDealRows(): DealRegisterRow[] {
  const profiles = readSavedProfiles<FoundationProfile>();
  const leads = loadQualifiedLeads();
  const leadsById = new Map(leads.map(lead => [lead.id, lead]));
  const intakeById = new Map(loadCreatedRepLeads().map(lead => [lead.id, lead]));
  const storedLeads = loadRepWorkspace();
  const deals = loadPreviewDeals(leads);
  const work = new Map([...new Set(deals.map(deal => deal.rep))].map(rep => [rep, dealWork(rep)]));
  return deals.map((deal) => {
    const profile = deal.leadId ? profiles.find(row => row.leadId === deal.leadId) : undefined;
    const intake = deal.leadId ? intakeById.get(deal.leadId) : undefined;
    const qualified = deal.leadId ? leadsById.get(deal.leadId) : undefined;
    const lead = qualified && { ...intake, ...qualified, ...storedLeads[qualified.id] };
    const log = readProposalLog(deal.id);
    const activity = (work.get(deal.rep) ?? []).filter(item => item.dealId === deal.id && item.type !== "Private Rep Note");
    const latest = [deal.updatedAt, ...log.map(entry => entry.at), ...activity.map(item => item.changes?.at(-1)?.at ?? item.created)]
      .filter((date): date is string => Boolean(date)).sort((a, b) => Date.parse(b) - Date.parse(a))[0];
    const pending = activity.filter(item => !item.done);
    const scheduled = pending.flatMap(item => [item.reminder, item.calendar]
      .filter((at): at is string => Boolean(at) && Number.isFinite(Date.parse(at ?? "")))
      .map(at => ({ at, action: item.action })))
      .sort((a, b) => Date.parse(a.at) - Date.parse(b.at))[0];
    const next = scheduled?.action || pending.find(item => item.action.trim())?.action || deal.next;
    const nextFollowUpAt = scheduled?.at;
    const due = nextFollowUpAt ? logDate(nextFollowUpAt) : pending.some(item => item.action.trim()) ? "Not scheduled" : deal.due;
    return { ...resolveFoundation(deal, profiles), profile, next, due, nextFollowUpAt, clientLead: lead, originalLeadNotes: intake?.leadNotes, leadSource: lead?.leadSource, leadRelationship: getLeadSourceType(lead?.leadSource, lead?.leadRelationship), updatedAt: latest, proposalPrices: log.length ? [...(deal.proposalPrices ?? []), ...log.map(entry => entry.prices)] : deal.proposalPrices };
  });
}

export default function DealsWorkspace({ prices, inventory, initialView, requestedRep, requestedDealId, requestedWorkspace, registerReturn }: { prices:PriceBasis[]; inventory:InventoryItem[]; initialView:"rep"|"management"; requestedRep?: string; requestedDealId?: string; requestedWorkspace?: "discovery" | "assessment" | "performance" | "queue"; registerReturn?: string }) {
  const { open: admitSelection, cancel: cancelSelection } = useReviewAdmission();
  const repName = previewRepName(requestedRep);
  const [view, setView] = useState(initialView);
  const [page, setPage] = useState<DealPage>(requestedWorkspace === "discovery" || requestedWorkspace === "assessment" || requestedWorkspace === "queue" ? requestedWorkspace : "summary");
  const [metric, setMetric] = useState("");
  const [targets, setTargets] = useState<Record<string,number>>({});
  const [targetRep, setTargetRep] = useState(repName);
  const [targetInput, setTargetInput] = useState("");
  useEffect(() => {
    try { setTargets(JSON.parse(localStorage.getItem("yeg-monthly-sales-targets") || "{}") || {}); } catch { setTargets({}); }
  }, []);
  const [draft, setDraft] = useState(emptySearch);
  const [applied, setApplied] = useState(emptySearch);
  const monthPicker = useRef<HTMLDetailsElement>(null);
  const [registerView, setRegisterView] = useState<"summary" | "queue">(requestedWorkspace === "queue" ? "queue" : "summary");
  const front = page === "summary" || page === "queue";
  const [dealRows, setDealRows] = useState<DealRegisterRow[]>([]);
  const [selectedDeal, setSelected] = useState<Deal>();
  const [stageMessage, setStageMessage] = useState("");
  const [pendingStage, setPendingStage] = useState<{ deal: Deal; status: DealStatus } | null>(null);
  useEffect(() => {
    let active = true;
    async function initialise() {
      if (process.env.NODE_ENV === "development" && !hostedReview && repName === "Jack" && ["localhost", "127.0.0.1"].includes(window.location.hostname)) {
        await seedJackLocalDeals();
      }
      // Keep legacy storage IDs so existing notes, proposals and bookmarks still resolve.
      for (const lead of loadQualifiedLeads()) {
        if ((initialView === "management" || lead.leadOwner === repName) && (!lead.dealNumber || lead.dealNumber.startsWith("DEAL-"))) {
          await reserveRepNumber("D", lead.id, lead.leadOwner, lead.statusChangedAt || lead.leadCreationDate);
        }
      }
      if (!active) return;
      const current = readDealRows();
      const requested = current.find((deal) => (deal.id === requestedDealId || (requestedDealId && deal.displayNumber === requestedDealId)) && (initialView === "management" || deal.rep === repName));
      const nextDeal = requested ?? current.find((deal) => initialView === "management" || deal.rep === repName);
      setDealRows(current);
      setSelected(nextDeal);
      if (requestedWorkspace === "assessment" || requestedWorkspace === "discovery") setPage(requestedWorkspace);
      else if (requestedWorkspace === "queue" && !requested) setPage("queue");
      else setPage(requestedWorkspace === "performance" || !requested ? "summary" : "space");
    }
    void initialise();
    return () => { active = false; };
  }, [initialView, repName, requestedDealId, requestedWorkspace]);
  const [proposalReview, setProposalReview] = useState<ProposalReviewData | null>(null);
  useEffect(() => {
    const refresh = () => setDealRows(readDealRows());
    window.addEventListener("storage", refresh);
    window.addEventListener("focus", refresh);
    window.addEventListener("deal-work-changed", refresh);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("deal-work-changed", refresh);
    };
  }, []);
  const visibleDeals = useMemo(() => dealRows.filter((deal) => view === "management" || deal.rep === repName), [dealRows, view, repName]);
  const shown = visibleDeals.filter(deal => {
    const term = applied.query.trim().toLowerCase();
    const digits = term.replace(/[^0-9]/g, "");
    const phoneMatch = digits.length > 0 && /^[+0-9 ().-]+$/.test(term) && deal.phone.replace(/[^0-9]/g, "").includes(digits);
    return (phoneMatch || [deal.client, deal.id, deal.displayNumber ?? deal.id, deal.email, deal.address, deal.location, dealStatusLabel(deal.stage)].some(value => value.toLowerCase().includes(term)))
      && (!applied.clientType || applied.clientType === dealClientType(deal))
      && (applied.months.length === allMonths.length ? fitsRegisterPeriod(deal.createdAt, "", applied.year)
        : applied.months.some(month => fitsRegisterPeriod(deal.createdAt, month, applied.year)));
  });
  const today = period(new Date().toISOString());
  const month = applied.months.length === 1 ? applied.months[0] : today.month;
  const year = applied.year || today.year;
  const monthLabel = registerMonths[Number(month) - 1]?.label + " " + year;
  const reps = Array.from(new Set(visibleDeals.map(d => d.rep)));
  const keyFor = (rep: string) => JSON.stringify([year,month,rep]);
  const targetKnown = reps.length > 0 && reps.every(rep => targets[keyFor(rep)] > 0);
  const target = reps.reduce((total,rep) => total + (targets[keyFor(rep)] || 0), 0);
  const proposals = shown.filter(d => d.proposalPrices?.length);
  const newClients = shown.filter(d => d.stage === "New Deal");
  const followUps = shown.filter(deal => dealStatusLabel(deal.stage) === "Follow Up");
  const won = shown.filter(d => d.stage === "Sale Won");
  const closed = shown.filter(d => d.stage === "Sale Won" || d.stage === "Sale Lost");
  const inTargetMonth = (d: DealRegisterRow) => {
    const date = period(d.wonAt);
    return d.stage === "Sale Won" && date.month === month && date.year === year;
  };
  const monthlyWins = won.filter(inTargetMonth);
  const totalValue = (deals: readonly Deal[]) => deals.reduce((total,d) => total + d.value, 0);
  const sales = totalValue(monthlyWins);
  const proposalOptions = proposals.flatMap(d => d.proposalPrices ?? []);
  const proposalValue = proposalOptions.reduce((total,prices) => total + (prices.length ? prices.reduce((a,b) => a+b,0)/prices.length : 0),0);
  const kpis = [
    {label:"Monthly Target", value:targetKnown ? money.format(target) : "Not set", detail:monthLabel, rows:monthlyWins},
    {label:"Target Milestone", value:targetKnown ? sales === target ? "Target reached" : money.format(Math.abs(target-sales)) + (sales > target ? " ahead" : " to go") : "—", detail:targetKnown ? Math.round(100*sales/target)+"% achieved · matching sales" : "Monthly target needed", rows:monthlyWins},
    {label:"New Clients", value:newClients.length, detail:"New Deal stage", rows:newClients},
    {label:"No. of Proposals", value:proposalOptions.length, detail:"Recorded proposals", rows:proposals},
    {label:"Follow Up", value:followUps.length, detail:"Deals in follow-up", rows:followUps},
    {label:"Proposal Value", value:money.format(proposalValue), detail:"Average option price per proposal", rows:proposals},
    {label:"Sales Won", value:money.format(totalValue(won)), detail:won.length + (won.length === 1 ? " sale" : " sales"), rows:won},
    {label:"Strike Rate", value:closed.length ? Math.round(100*won.length/closed.length)+"%" : "—", detail:won.length+" won / "+closed.length+" closed", rows:closed},
  ];
  const performance = requestedWorkspace === "performance";
  const statusCards = [
    { label: "All Deals", rows: shown },
    ...dealStatuses.map(status => ({ label: status, rows: shown.filter(deal => dealStatusLabel(deal.stage) === status) })),
  ];
  const registerDeals = (performance ? kpis : statusCards).find(card => card.label === metric)?.rows ?? shown;
  const selected = visibleDeals.find((deal) => deal.id === selectedDeal?.id) ?? visibleDeals[0];
  const selectedSaleHref = selected && saleSubmissionHref(selected);
  const openDeal = (deal: Deal) => void admitSelection(() => {
    setSelected(deal);
    setPage("space");
  });
  const changePage = (target: DealPage) => {
    if (target === "summary" && !front) target = registerView;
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
      setRegisterView("summary");
      setPage("summary");
    });
  };
  const saveStage = async (dealId:string, stage:DealStage) => {
    const deal = loadPreviewDeals(loadQualifiedLeads()).find((row) => row.id === dealId && (view === "management" || row.rep === repName));
    if (!deal || deal.stage === stage) return;
    if (deal.stage === "Sale Won") {
      const submitted = readSavedProfiles<FoundationProfile & { submission?: { path?: string; dealId?: string } }>()
        .some((profile) => profile.leadId === deal.leadId && profile.submission?.path === "approved" &&
          (!profile.submission.dealId || profile.submission.dealId === deal.id));
      if (submitted) { setStageMessage("The submitted sale is locked. Use the Admin correction process."); return; }
    }
    setStageMessage("");
    const updatedAt = new Date().toISOString();
    const code = stageCode(dealStatusLabel(stage));
    let reference = "";
    if (code) {
      try { reference = await reserveRepNumber(code, dealId, deal.rep, updatedAt); }
      catch { setStageMessage("Could not issue the stage reference. Please retry."); return; }
    }
    window.localStorage.setItem(dealOutcomeStorageKey(dealId), JSON.stringify({
      dealId, repName: deal.rep, dealStage: stage, outcome: dealOutcomeFromStage(stage), updatedAt,
    }));
    writeDealWork({
      id: crypto.randomUUID(), rep: deal.rep, dealId, client: deal.client, created: updatedAt,
      type: "Stage changed", activity: dealStatusWithReason(deal.stage) + " → " + dealStatusWithReason(stage) + (reference ? " · " + reference : ""), actor: view === "management" ? "Management" : repName, note: "", action: "",
    });
    setDealRows((current) => current.map((row) => row.id === dealId ? { ...row, stage, updatedAt, wonAt: stage === "Sale Won" ? updatedAt : undefined, managerApproval:stage === "No Response" } : row));
    setSelected((current) => current?.id === dealId ? { ...current, stage, managerApproval:stage === "No Response" } : current);
  };

  const changeStatus = (dealId: string, status: DealStatus) => {
    const deal = visibleDeals.find(row => row.id === dealId);
    if (!deal || (dealStatusLabel(deal.stage) === status && status !== "Deal Nurture")) return;
    setPendingStage({ deal, status });
  };

  const workspaceTabs = <nav className={styles.dealTabs} aria-label="Deal workspace pages">{tabs.map((tab) => <button aria-current={page === tab.key ? "page" : undefined} key={tab.key} disabled={!selected && tab.key !== "summary"} className={page === tab.key ? styles.activeTab : ""} onClick={() => changePage(tab.key)}><i>{tab.number}</i><span>{tab.label}</span></button>)}</nav>;

  return <main className={styles.app} data-rep={view === "rep" ? repName : undefined}>
    <aside className={styles.sidebar}><div className={styles.logo}><Image src="/yello-energy-group-logo.jpg" alt="Yello Energy Group" width={529} height={139} priority /></div><CrmSidebarNav active={view === "rep" && page === "assessment" ? "site-assessment" : "deals"} view={view} previewRep={repName} /></aside>
    <section className={styles.workspace}>
      <header className={styles.topbar}><div><span>SALES MATRIX</span><strong>{page === "discovery" ? "Client Assessment" : page === "assessment" ? "Site Assessment" : page === "space" ? "Deal Space" : "Deal Management"}</strong></div><div className={styles.switch}><button className={view === "rep" ? styles.active : ""} onClick={() => changeView("rep")}>Rep view</button><button className={view === "management" ? styles.active : ""} onClick={() => changeView("management")}>Management</button></div></header>
      <div className={styles.content}>
        {stageMessage && <p role="status">{stageMessage}</p>}
        <ClientRegisterBack token={registerReturn}>
          {selected && !front && <button type="button" onClick={() => changePage("summary")}>← {registerView === "queue" ? "Back to Work Queue" : "Back to Deal Register"}</button>}
        </ClientRegisterBack>
        {selected && (page === "discovery" || page === "space" || page === "workspace" || page === "conversation") ? (
          <header data-crm-hero className={`crm-workspace-hero ${styles.hero} ${styles.clientHero}`}>
            <div>
              <span>{selected.displayNumber ?? selected.id} · {selected.system} · {dealStatusLabel(selected.stage)}{selected.relatedDealId && ` · Previous deal ${selected.relatedDealId}`}</span>
              <h1>{selected.client}</h1>
              <p>{selected.profile ? selected.address || selected.location : [...new Set([selected.address, selected.location].filter(Boolean))].join(" · ")}</p>
            </div>
            <ContactDetails key={selected.id} deal={selected} labelled />
            <aside><b>Next action</b><strong>{selected.next}</strong><small>{selected.due}</small>{selectedSaleHref && <Link href={selectedSaleHref}>Open Sale Submission</Link>}</aside>
          </header>
        ) : page === "assessment" && selected ? null : (
          <section data-crm-hero className={`crm-workspace-hero ${styles.hero}`}><div><h1>{front ? "Deal Management" : page === "assessment" ? "Site Assessment" : selected?.client ?? "No assigned deals"}</h1>{!front && selected && <p>{selected.displayNumber ?? selected.id} · {selected.system} · {dealStatusLabel(selected.stage)}</p>}</div></section>
        )}
        {!front && !(page === "assessment" && selected) && workspaceTabs}
        {page === "assessment" && !selected && <p role="status">No deals are assigned to this rep yet. A deal must be assigned before you can start a site assessment.</p>}
        {page === "summary" && performance && <section id="sales-performance" className={styles.salesMetrics} aria-label="Sales performance">
          <header><h2>{view === "management" ? "Team sales" : repName + "’s sales"}</h2><span>Target month · {monthLabel}</span></header>
          <div className={styles.metricGrid}>{kpis.map(card => <button type="button" key={card.label} aria-pressed={metric === card.label}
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
        {front && <section className={styles.boardTools} aria-label="Deal Management views">
          <h2>{view === "management" ? "Team Deals" : "My Deals"}</h2>
          <div>
            <button type="button" aria-pressed={page === "summary"} onClick={() => { setRegisterView("summary"); changePage("summary"); }}>List View</button>
            <button type="button" aria-pressed={page === "queue"} onClick={() => { setRegisterView("queue"); changePage("queue"); }}>Work Queue</button>
            <Link href={"/rep-dashboard?" + new URLSearchParams({ rep: repName, workspace: "calendar", fromDeals: page === "queue" ? "queue" : "list", dealView: view })}>Calendar</Link>
          </div>
        </section>}
        {page === "summary" && <div className={performance ? undefined : styles.registerControls}>
          {!performance && <section className={`${prospectStyles.statusOverview} ${styles.dealCounts}`} aria-label="Deal counts">
            {statusCards.map(card => <button type="button" key={card.label}
              aria-pressed={(metric || "All Deals") === card.label}
              onClick={() => setMetric(current => current === card.label ? "" : card.label)}>
              <span>{card.label}</span><strong>{card.rows.length}</strong>
            </button>)}
          </section>}
          <form className={`${prospectStyles.toolbar} ${styles.registerSearch}`} aria-label="Search deals" onSubmit={event => {
            event.preventDefault();
            if (monthPicker.current) monthPicker.current.open = false;
            void admitSelection(() => { setApplied(draft); setMetric(""); });
          }}>
            <label className={prospectStyles.searchField}><span>Search Deals</span><input type="search" placeholder="Name, ID, phone, location" value={draft.query} onChange={e => setDraft({ ...draft, query: e.target.value })} /></label>
            <div className={prospectStyles.monthFilter}><span id="deal-month-label">Months</span>
              <details ref={monthPicker} data-close-on-outside="true"><summary aria-labelledby="deal-month-label deal-month-value"><span id="deal-month-value">{draft.months.length === allMonths.length ? "All Months" : draft.months.length === 1 ? registerMonths.find(({ value }) => value === draft.months[0])?.label : draft.months.length ? draft.months.length + " months selected" : "Select months"}</span></summary>
                <fieldset aria-label="Months">
                  <label><input type="checkbox" checked={draft.months.length === allMonths.length} onChange={event => setDraft({ ...draft, months: event.target.checked ? allMonths : [] })} />All Months</label>
                  {registerMonths.map(({ value, label }) => <label key={value}><input type="checkbox" checked={draft.months.includes(value)}
                    onChange={event => setDraft({ ...draft, months: event.target.checked ? [...draft.months, value] : draft.months.filter(month => month !== value) })} />{label}</label>)}
                </fieldset>
              </details>
            </div>
            <label><span>Year</span><select value={draft.year} onChange={e => setDraft({ ...draft, year: e.target.value })}><option value="">All Years</option>{registerYears(visibleDeals.map(deal => deal.createdAt)).map(year => <option key={year}>{year}</option>)}</select></label>
            <label><span>{CLIENT_TYPE_LABEL}</span><select value={draft.clientType} onChange={e => setDraft({ ...draft, clientType: e.target.value })}><option value="">All client types</option>{clientTypes.map(type => <option key={type}>{type}</option>)}</select></label>
            <button type="submit" className={prospectStyles.searchButton} disabled={!draft.months.length}>Submit</button><button type="button" onClick={() => {
              cancelSelection();
              if (monthPicker.current) monthPicker.current.open = false;
              setDraft(emptySearch); setApplied(emptySearch); setMetric("");
            }}>Clear</button>
          </form>
        </div>}
        {page === "summary" && <DealsSummary deals={registerDeals} onOpen={openDeal} />}
        {page === "queue" && <DealWorkQueue deals={visibleDeals} management={view === "management"} onOpen={openDeal} />}
        {(page === "space" || page === "workspace" || page === "conversation") && selected && <DealSpace key={selected.id} deal={selected} management={view === "management"} onStatusChange={status => changeStatus(selected.id, status)} />}
        {page === "discovery" && selected && <ClientAssessment key={selected.id} deal={selected} management={view === "management"} />}
        {page === "assessment" && selected && <Assessment workspaceTabs={workspaceTabs} key={selected.id} deals={visibleDeals} onSelect={setSelected} deal={selected} management={view === "management"} onNavigate={changePage} admitSelection={admitSelection} />}
        {page === "proposal" && selected && <Proposal prices={prices} key={selected.id} inventory={inventory} deal={selected} onNavigate={changePage} onGenerate={proposal => {
          const entry = { at: new Date().toISOString(), prices: proposal.options.map(option => option.price), systemType: proposal.systemType, options: proposal.options };
          const previous = readProposalLog(selected.id);
          localStorage.setItem(proposalLogKey(selected.id), JSON.stringify([...previous, entry]));
          setDealRows(rows => rows.map(row => row.id === selected.id ? {
            ...row, updatedAt: entry.at, proposalPrices: [...(row.proposalPrices ?? []), entry.prices],
          } : row));
          setProposalReview(proposal);
        }} />}
        {page === "review" && selected && <ViewProposal deal={selected} proposal={proposalReview} onNavigate={changePage} />}
        {page === "order" && selected && <SubmitOrder deal={selected} onNavigate={changePage} />}
        {pendingStage && <ConfirmSaleStage deal={pendingStage.deal} to={pendingStage.status} onClose={() => setPendingStage(null)} onConfirm={stage => {
          const latest = loadPreviewDeals(loadQualifiedLeads()).find((row) => row.id === pendingStage.deal.id);
          if (latest?.stage === pendingStage.deal.stage) saveStage(pendingStage.deal.id, stage);
          else { setDealRows(readDealRows()); setStageMessage("The Deal Status changed. Review the latest stage before trying again."); }
          setPendingStage(null);
        }} />}
      </div>
    </section>
  </main>;
}

function DealsSummary({ deals, onOpen }: { deals: DealRegisterRow[]; onOpen: (deal: Deal) => void }) {
  const headings = ["Client Name", "Deal ID", "Lead ID", "Deal Status", "System Type", CLIENT_TYPE_LABEL, LEAD_TYPE_LABEL, "Next Follow Up", "Creation Log", "Last Update"];
  return <section className={styles.summaryPanel} aria-label="Deal register">
    <CrmScrollArea className={`crm-register-grid ${styles.dealTable}`} role="table" aria-label="Deal register">
      <div className={`crm-register-heading ${styles.tableHead}`} role="row">{headings.map(heading => <span key={heading} role="columnheader">{heading}</span>)}</div>
      {deals.map(deal => <article key={deal.id} role="row">
        <div className={styles.clientIdentity} role="rowheader">
          <button type="button" className={`${styles.clientCell} crm-record-name`} title={deal.client} onClick={() => onOpen(deal)}><strong>{deal.client}</strong></button>
          <ContactDetails deal={deal} />
        </div>
        <p role="cell">{deal.displayNumber ?? deal.id}</p>
        <div role="cell" className={styles.leadIdCell}>{deal.clientLead ? <LeadDetailsPopup lead={deal.clientLead} originalLeadNotes={deal.originalLeadNotes} showLeadPreview /> : "—"}</div>
        {[dealStatusLabel(deal.stage), deal.system, dealClientType(deal), deal.leadRelationship ?? "Not recorded"].map((value, index) => <div key={headings[index + 3]} className={styles.stageCell} role="cell"><span className={styles.stageBadge}>{value}</span></div>)}
        <p role="cell">{deal.nextFollowUpAt ? <time dateTime={deal.nextFollowUpAt}>{logDate(deal.nextFollowUpAt)}</time> : "—"}</p>
        <p role="cell">{logDate(deal.createdAt)}</p>
        <p role="cell">{logDate(deal.updatedAt)}</p>
      </article>)}
    </CrmScrollArea>
    {!deals.length && <p className={styles.emptyBoard}>No deals match the current selection.</p>}
  </section>;
}

type QueueTiming = "Overdue" | "Due Today" | "Upcoming" | "Unscheduled";
const queueTimings: QueueTiming[] = ["Overdue", "Due Today", "Upcoming", "Unscheduled"];

function DealWorkQueue({ deals, management, onOpen }: { deals: Deal[]; management: boolean; onOpen: (deal: Deal) => void }) {
  const [items, setItems] = useState<DealWorkItem[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const [filter, setFilter] = useState<QueueTiming | null>(null);
  const [expanded, setExpanded] = useState<"pending" | "completed" | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const refresh = () => {
      const owners = new Set(deals.map(deal => deal.rep));
      const assignedOwners = new Map(deals.map(deal => [deal.id, deal.rep]));
      setItems([...owners].flatMap(dealWork).filter(item =>
        item.action?.trim() && assignedOwners.get(item.dealId) === item.rep && (!management || item.type !== "Private Rep Note"),
      ));
      setNow(Date.now());
    };
    refresh();
    window.addEventListener("deal-work-changed", refresh);
    window.addEventListener("storage", refresh);
    window.addEventListener("focus", refresh);
    const clock = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => {
      window.clearInterval(clock);
      window.removeEventListener("deal-work-changed", refresh);
      window.removeEventListener("storage", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, [deals, management]);

  useEffect(() => { if (expanded) dialog.current?.showModal(); }, [expanded]);

  const today = sydneyRecordDate(new Date(now).toISOString());
  function dueTime(item: DealWorkItem) {
    const due = Date.parse(item.reminder || item.calendar || "");
    return Number.isFinite(due) ? due : Number.MAX_VALUE;
  }
  function timing(item: DealWorkItem): QueueTiming {
    const due = dueTime(item);
    if (due === Number.MAX_VALUE) return "Unscheduled";
    if (due < now) return "Overdue";
    return sydneyRecordDate(new Date(due).toISOString()) === today ? "Due Today" : "Upcoming";
  }

  const pending = items.filter(item => !item.done).sort((a, b) => dueTime(a) - dueTime(b) || a.created.localeCompare(b.created));
  const completedAt = (item: DealWorkItem) => item.changes?.at(-1)?.at ?? item.created;
  const completed = items.filter(item => item.done).sort((a, b) => completedAt(b).localeCompare(completedAt(a)));
  const filteredPending = filter ? pending.filter(item => timing(item) === filter) : pending;

  function toggleDone(item: DealWorkItem) {
    if (management) return;
    const latest = dealWork(item.rep).find(record => record.id === item.id && record.dealId === item.dealId);
    if (!latest || Boolean(latest.done) !== Boolean(item.done)) return;
    const done = !latest.done;
    writeDealWork({ ...latest, done, changes: [...(latest.changes ?? []), { at: new Date().toISOString(), done }] });
  }
  function actionTable(list: DealWorkItem[], done: boolean) {
    return <CrmScrollArea className={prospectStyles.queueScroll} aria-label={done ? "Completed deal actions" : "Pending deal actions"}>
      <table className="crm-front-register">
        <thead><tr><th scope="col">Client Name</th><th scope="col">{done ? "Completed Action" : "Next Action"}</th></tr></thead>
        <tbody>
          {list.map(item => {
            const deal = deals.find(record => record.id === item.dealId);
            const at = done ? item.changes?.at(-1)?.at : item.reminder || item.calendar;
            return deal && <tr key={item.id}>
              <th scope="row">
                <button type="button" className="crm-record-name" title={deal.client} onClick={() => { setExpanded(null); onOpen(deal); }}>{deal.client}</button>
                <small>{dealStatusLabel(deal.stage)}</small>
              </th>
              <td><div className={styles.queueActionCell}>
                <div>
                  <span title={item.action}>{item.action}</span>
                  {at ? <time dateTime={at}>{logDate(at)}</time> : !done && <small>Unscheduled</small>}
                </div>
                {!management && <button type="button" className={prospectStyles.boardAction}
                  aria-label={(done ? "Reopen " : "Complete ") + item.action + " for " + deal.client}
                  onClick={() => toggleDone(item)}>{done ? "Reopen" : "Complete"}</button>}
              </div></td>
            </tr>;
          })}
          {!list.length && <tr><td colSpan={2}>{done ? "No completed actions." : "No pending actions in this group."}</td></tr>}
        </tbody>
      </table>
    </CrmScrollArea>;
  }

  return <section className={`${prospectStyles.queueDashboard} ${styles.dealQueue}`} aria-label="Deal Work Queue">
    <div className={prospectStyles.queueOverview}>
      <section className={prospectStyles.queueTotal} aria-label="Total Actions"><h3>Total Actions</h3><strong>{items.length}</strong></section>
      <section className={prospectStyles.queueTotal} aria-label="Actions to Complete"><h3>Actions to Complete</h3><strong>{pending.length}</strong></section>
    </div>
    <div className={`${prospectStyles.actionMetrics} ${styles.queueFilters}`} role="group" aria-label="Action filters">
      {queueTimings.map(category => <button key={category} type="button" aria-pressed={filter === category}
        onClick={() => setFilter(current => current === category ? null : category)}>
        <span>{category}</span><strong>{pending.filter(item => timing(item) === category).length}</strong>
      </button>)}
    </div>
    <div className={prospectStyles.queueGrid}>
      <section className={prospectStyles.queuePanel} aria-label="Actions Completed">
        <header><h3>Actions Completed</h3><strong>{completed.length}</strong></header>
        <div className={prospectStyles.queuePreview}>{actionTable(completed.slice(0, queuePreviewSize), true)}</div>
        {completed.length > queuePreviewSize && <footer><button type="button" className={prospectStyles.boardAction} aria-haspopup="dialog" onClick={() => setExpanded("completed")}>View all {completed.length} completed actions</button></footer>}
      </section>
      <section className={prospectStyles.queuePanel} aria-label="Actions Pending">
        <header>
          <h3>Actions Pending{filter && <small>{filter}</small>}</h3>
          {filter && <button type="button" className={prospectStyles.boardAction} onClick={() => setFilter(null)}>All Actions</button>}
          <strong>{filteredPending.length}</strong>
        </header>
        <div className={prospectStyles.queuePreview}>{actionTable(filteredPending.slice(0, queuePreviewSize), false)}</div>
        {filteredPending.length > queuePreviewSize && <footer><button type="button" className={prospectStyles.boardAction} aria-haspopup="dialog" onClick={() => setExpanded("pending")}>View all {filteredPending.length} pending actions</button></footer>}
      </section>
    </div>
    {expanded && <dialog ref={dialog} className={prospectStyles.queueDialog} aria-labelledby="deal-queue-title" onClose={() => setExpanded(null)}>
      <header>
        <h2 id="deal-queue-title">{expanded === "completed" ? "Actions Completed" : "Actions Pending"}</h2>
        <button type="button" className={prospectStyles.boardAction} onClick={() => dialog.current?.close()}>Close</button>
      </header>
      {actionTable(expanded === "completed" ? completed : filteredPending, expanded === "completed")}
    </dialog>}
  </section>;
}

function DealWorkspace({ deal, management, onNavigate }: { deal:Deal; management:boolean; onNavigate:(page:DealPage)=>void }) {
  return <section className={styles.dealWorkspace}><div className={styles.dealMain}><header><div><span>{deal.displayNumber ?? deal.id} · {dealStatusLabel(deal.stage)}</span><h2>{deal.client}</h2><p>{deal.address}</p></div><ContactDetails deal={deal} /></header><div className={styles.progressCard}><span>DEAL PROGRESS</span><div><i style={{ width:`${deal.progress}%` }} /></div><strong>{deal.progress}%</strong></div><div className={styles.nextAction}><span>NEXT BEST ACTION</span><h3>{deal.next}</h3><p>{deal.due}</p><button>Complete & Set Next Action</button></div><div className={styles.workspaceGrid}><article><span>PROJECT</span><strong>{deal.system}</strong><small>{deal.assessmentType} assessment</small></article><article><span>PROPOSAL SIGNAL</span><strong>{deal.proposal}</strong><small>{deal.signal}</small></article><article><span>LAST CONVERSATION</span><strong>{deal.lastConversation}</strong><small>Open Conversation Summary for full context</small></article>{!management && <article><span>ESTIMATED COMMS</span><strong>{money.format(deal.comms)}</strong><small>Estimate only until management approval</small></article>}</div></div><aside className={styles.dealSide}><section><span>CLIENT CONTACT</span><a href={`tel:${deal.phone}`}>☎ {deal.phone}</a><a href={`mailto:${deal.email}`}>✉ {deal.email}</a></section><section><span>WORK THE DEAL</span><button onClick={() => onNavigate("conversation")}>Record Conversation</button><button onClick={() => onNavigate("assessment")}>Open Assessment</button><button onClick={() => onNavigate("proposal")}>Build Proposal</button><button onClick={() => onNavigate("review")}>View Proposal</button><button onClick={() => onNavigate("order")}>Check Submit Order</button></section><section><span>CLIENT HISTORY</span><p>Every saved conversation, message, stage change and promise remains in chronological order.</p><Link href={"/client-activity?" + new URLSearchParams(management ? { leadId: deal.leadId ?? "" } : { view: "rep", rep: deal.rep, leadId: deal.leadId ?? "" })}>Open Activity Log</Link></section></aside></section>;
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
  return <section className={styles.conversationPage}><header className={styles.sectionTitle}><div><span>CONVERSATION SUMMARY</span><h2>Remember the person—not just the pipeline stage.</h2><p>Capture what mattered, what was promised and exactly what should happen next.</p></div><b>{saved ? "SAVED" : "REP ACTION"}</b></header><div className={styles.conversationIntro}><div><span>{deal.displayNumber ?? deal.id}</span><h3>{deal.client}</h3><p>{deal.phone} · {deal.email}</p></div><ContactDetails deal={deal} /><aside><strong>LAST CONVERSATION</strong><span>{deal.lastConversation}</span></aside></div><nav className={styles.conversationPrompts} aria-label="Conversation summary starters"><span>QUICK START</span>{quickPrompts.map((prompt) => <button key={prompt} onClick={() => { setOutcome(prompt === "No Response" ? "No Response" : "Follow Up"); setSummary(`${prompt}: `); }}>{prompt}</button>)}</nav><div className={styles.conversationLayout}><section className={styles.conversationForm}><header><span>LOG THE CONVERSATION</span><h3>What did you learn?</h3><p>Connected calls, emails and messages will prefill what the system knows. The rep verifies and adds the human context.</p></header><div className={styles.conversationMeta}><label><span>Contact Method</span><select value={channel} onChange={(event) => setChannel(event.target.value)}><option>Phone Call</option><option>SMS</option><option>Email</option><option>WhatsApp</option><option>Video Meeting</option><option>Face to Face</option><option>No Response Attempt</option></select></label><label><span>Person Spoken To</span><input value={person} onChange={(event) => setPerson(event.target.value)} placeholder="Name and relationship to decision" /></label><label><span>Conversation Outcome</span><select value={outcome} onChange={(event) => setOutcome(event.target.value)}><option>Follow Up</option><option>Project Assessment</option><option>Prepare Proposal</option><option>Proposal Sent</option><option>Negotiation</option><option>Timeframe</option><option>No Response</option><option>Sale Won</option><option>Sale Lost</option></select></label></div><div className={styles.conversationText}><label><span>Conversation Summary</span><textarea value={summary} onChange={(event) => setSummary(event.target.value)} placeholder="What did the client say? What changed since the last conversation?" /></label><label><span>Client Priorities & Buying Signals</span><textarea value={priorities} onChange={(event) => setPriorities(event.target.value)} placeholder="Price, quality, savings, finance, timing, trust, technical detail, urgency or another priority." /></label><label><span>Questions, Concerns or Objections</span><textarea value={objections} onChange={(event) => setObjections(event.target.value)} placeholder="Record the concern in the client's own words where useful." /></label><label><span>Promises & Commitments</span><textarea value={commitments} onChange={(event) => setCommitments(event.target.value)} placeholder="What did we promise? What did the client agree to provide or do?" /></label></div>{timeframeRequired && <div className={styles.conditionalConversation}><strong>TIMEFRAME DETAILS REQUIRED</strong><label><span>Why does the client need more time?</span><input value={timeframeReason} onChange={(event) => setTimeframeReason(event.target.value)} placeholder="Reason given by the client" /></label><label><span>Expected Decision Date</span><input type="date" value={decisionDate} onChange={(event) => setDecisionDate(event.target.value)} /></label></div>}{nextActionRequired && <div className={styles.nextConversation}><label><span>Follow-Up Date & Time</span><input type="datetime-local" value={followUp} onChange={(event) => setFollowUp(event.target.value)} /></label></div>}<div className={styles.saveConversation}><div><b>{ready ? "READY TO SAVE" : "COMPLETE THE CLIENT CONTEXT"}</b><span>Saving updates the Deal summary, stage, next action, reminder and append-only Activity Log.</span></div><button disabled={!ready} onClick={() => setSaved(true)}>Save Conversation</button></div></section><aside className={styles.conversationHistory}><header><span>CLIENT CONVERSATION HISTORY</span><h3>Latest to oldest</h3></header>{history.map((item) => <article key={`${item.when}-${item.title}`}><div><span>{item.channel}</span><time>{item.when}</time></div><h4>{item.title}</h4><p>{item.detail}</p><small>Next: {item.next}</small></article>)}<Link href={"/client-activity?" + new URLSearchParams({ view: "rep", rep: deal.rep, leadId: deal.leadId ?? "" })}>Open Complete Activity Log</Link></aside></div><footer className={styles.stageActions}><button onClick={() => onNavigate("workspace")}>← Return to Deal</button><button onClick={() => onNavigate("assessment")}>Continue to Assessment →</button></footer></section>;
}

type DealNote = { id:number; at:string; when:string; type:string; text:string; next:string; private:boolean };

function DealSpace({ deal, management, onStatusChange }: { deal: DealRegisterRow; management: boolean; onStatusChange: (status: DealStatus) => void }) {
  const [section, setSection] = useState<"snapshot" | "work">("work");
  const noteTypes = ["Call / Conversation", "Email or SMS", "Client Request", "Objection / Reason", "Follow-Up", "Timeframe", ...(management ? [] : ["Private Rep Note"])];
  const [noteType, setNoteType] = useState(noteTypes[0]);
  const [note, setNote] = useState("");
  const [reviewNote, setReviewNote] = useState(false);
  const [nextAction, setNextAction] = useState("");
  const [timeframeReason, setTimeframeReason] = useState("");
  const [decisionDate, setDecisionDate] = useState("");
  const [feedback, setFeedback] = useState("");
  useEffect(() => {
    const draft = readDealDraft(new URLSearchParams(location.search).get("draft"));
    if (!draft || draft.rep !== deal.rep || draft.dealId !== deal.id) return;
    setNoteType(draft.type === "Email, SMS or WhatsApp" ? "Email or SMS" : draft.type); setNote(draft.note); setNextAction(draft.action);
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
    location.assign("/rep-dashboard?" + new URLSearchParams({rep:deal.rep, dealId:deal.id, workspace, draft:key, dealView:management ? "management" : "rep"}));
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
    id: item.id, at: item.created, when: dealLogTime.format(new Date(item.created)), type: item.reminder ? "Reminder set" : item.calendar ? "Calendar event booked" : item.note ? "Note · " + item.type : item.type,
    text: [item.note || item.activity || item.action, item.actor, (item.calendar || item.reminder) && item.note && item.action !== item.note && item.action, (item.calendar || item.reminder) && dealLogTime.format(new Date((item.calendar || item.reminder)!))].filter(Boolean).join(" · "), next: item.action, private: item.type === "Private Rep Note",
  }))];
  const timeframe = noteType === "Timeframe";
  const ready = Boolean(note.trim());
  function record() {
    const text = [note.trim(), timeframe && timeframeReason.trim() && "Reason: " + timeframeReason.trim(),
      timeframe && decisionDate && "Expected decision: " + decisionDate].filter(Boolean).join(" ");
    const item: DealWorkItem = { id: crypto.randomUUID(), created: new Date().toISOString(),
      rep: deal.rep, dealId: deal.id, client: deal.client, type: noteType, note: text, action: nextAction.trim(), actor: management ? "Management" : deal.rep
 };
    try { writeDealWork(item); }
    catch { setFeedback("Unable to save in this browser. Your note is still here."); return false; }
    setNote(""); setNextAction(""); setTimeframeReason(""); setDecisionDate("");
    return true;
  }
  function addNote() {
    if (!ready) return;
    if (!reviewNote) { setReviewNote(true); return; }
    if (record()) { setReviewNote(false); setFeedback("Deal note saved."); }
  }
  const [assignmentHistory, setAssignmentHistory] = useState<DealNote[]>([]);
  useEffect(() => {
    const formatDate = crmDateFormatter({
      timeZone: "Australia/Sydney", dateStyle: "medium", timeStyle: "short",
    });
    const relevant = loadReactivationEvents().filter((event) =>
      event.record.kind === "Deal" && event.resultId === deal.id && (management || event.assignedTo === deal.rep),
    );
    setAssignmentHistory(relevant.map((event, index) => ({
      id: -1 - index, at: event.at,
      when: formatDate.format(new Date(event.at)),
      type: event.action === "New Deal" ? "Follow-up deal" : event.action === "Reopen" ? "Deal reopened" : "Deal reassigned",
      text: `Previous deal stage: ${event.record.stage}`,
      next: event.note,
      private: false,
    })));
  }, [deal.id, deal.rep, management]);
  const changes = saved.filter(item => !management || item.type !== "Private Rep Note").flatMap(item => (item.changes || []).map((change, index) => ({id:item.id + "-" + index, at:change.at, when:dealLogTime.format(new Date(change.at)), type:change.done ? "Task completed" : "Task reopened", text:item.action, next:"", private:item.type === "Private Rep Note"})));
  const activityEntries = [...entries, ...changes, ...assignmentHistory].sort((a,b) => b.at.localeCompare(a.at));
  const noteEntries = saved.filter(item => item.note.trim() && (!management || item.type !== "Private Rep Note")).map(item => ({
    id: item.id, when: dealLogTime.format(new Date(item.created)), type: item.type,
    text: [item.note, item.actor].filter(Boolean).join(" · "),
  }));
  const lastContact = saved.find(item => item.note.trim() && ["Call / Conversation", "Email or SMS", "Email, SMS or WhatsApp"].includes(item.type));
  const nurtureReason = deal.stage === "Timeframe" || deal.stage === "No Response" ? deal.stage : null;
  return <section className={styles.dealSpace}>
    <div className={styles.recordSwitch} role="group" aria-label="Deal record">
      <button type="button" aria-pressed={section === "snapshot"} onClick={() => setSection("snapshot")}>Client Snapshot</button>
      <button type="button" aria-pressed={section === "work"} onClick={() => setSection("work")}>Work Deal</button>
      <div className={styles.stageActionsRow}>
        {nurtureReason && <button type="button" onClick={() => onStatusChange("Deal Nurture")}>Nurture Reason · {nurtureReason}</button>}
        <label className={styles.dealStageField}>Deal Status<select value={dealStatusLabel(deal.stage)} onChange={event => onStatusChange(event.target.value as DealStatus)}>{dealStatuses.map(status => <option key={status}>{status}</option>)}</select></label>
      </div>
    </div>
    <section className={styles.clientSnapshot} hidden={section !== "snapshot"}><header><span>CLIENT SNAPSHOT</span><h3>{deal.client}</h3></header>{deal.clientLead && <div className={styles.clientDetailsAction}><LeadDetailsPopup showLeadPreview key={deal.id} lead={deal.clientLead} originalLeadNotes={deal.originalLeadNotes} /></div>}<dl><div><dt>Location</dt><dd>{deal.location}</dd></div><div><dt>Lead Source</dt><dd>{deal.leadSource || "Not recorded"}</dd></div><div><dt>System Type</dt><dd>{deal.system}</dd></div><div><dt>Assessment</dt><dd>{deal.assessmentType}</dd></div><div><dt>Proposal</dt><dd>{deal.proposal} · {deal.signal}</dd></div>{!management && <div><dt>Estimated Comms</dt><dd className={styles.commissionAmount}>{money.format(deal.comms)}</dd></div>}</dl></section>
    <DealAttachments key={deal.id} dealId={deal.id} profile={deal.profile} profileHref={!management && deal.leadId ? "/client-profile?" + new URLSearchParams({leadId:deal.leadId,rep:deal.rep,dealId:deal.id,from:"deals"}) : undefined} />
    <div hidden={section !== "work"}>
    {deal.managerApproval && <div className={styles.managerApproval}><strong>SALES MANAGER APPROVAL REQUESTED</strong><span>No Response cannot be closed by the rep. Management must review the contact history and contact the client.</span></div>}
      <section className={styles.dealBrief} aria-label="Client and conversation">
        <div><h3>Lead notes</h3><p>{deal.originalLeadNotes?.trim() || deal.clientLead?.leadNotes?.trim() || "No lead notes recorded."}</p></div>
        <div><h3>Last conversation</h3><p>{lastContact?.note || "No conversation recorded yet."}</p>
          {lastContact && <small>{logDate(lastContact.created)} · {lastContact.actor || deal.rep}</small>}
        </div>
      </section>
      <section className={styles.noteComposer}><header><h3>Notes</h3></header><fieldset className={styles.noteFields} disabled={reviewNote}><label><span>Note Type</span><select value={noteType} onChange={(event) => setNoteType(event.target.value)}>{noteTypes.map((item) => <option key={item}>{item}</option>)}</select></label><label><span>Next Action</span><input value={nextAction} onChange={(event) => setNextAction(event.target.value)} placeholder="One clear action—who will do what?" /></label><label className={styles.noteText}><span>{noteType === "Private Rep Note" ? "Private note" : "Deal Note"}</span><textarea value={note} onChange={(event) => setNote(event.target.value)} placeholder="Keep it factual, short and useful for the next conversation." /></label>{timeframe && <><label><span>Timeframe Reason</span><input value={timeframeReason} onChange={(event) => setTimeframeReason(event.target.value)} placeholder="Why is the client waiting?" /></label><label><span>Expected Decision Date</span><input type="date" value={decisionDate} onChange={(event) => setDecisionDate(event.target.value)} /></label></>}</fieldset>{reviewNote && <button type="button" onClick={() => setReviewNote(false)}>Back to edit</button>}<button className={styles.addDealNote} disabled={!ready} onClick={addNote}>{reviewNote ? "Confirm and save note" : "Review note"}</button>
        <button type="button" className={styles.scheduleButton} onClick={() => openDashboard("calendar")}>Add to Calendar</button>
        <button type="button" className={styles.scheduleButton} onClick={() => openDashboard("reminders")}>Set Reminder</button>
        {!management && <button type="button" className={styles.scheduleButton} onClick={() => openDashboard("notes")}>Open Dashboard Notes</button>}
        {feedback && <p role="status">{feedback}</p>}</section>
      {[
        { heading: "Deal Activity Log", rows: activityEntries, empty: "No activity recorded yet." },
        { heading: "Saved Notes", rows: noteEntries, empty: "No saved notes yet." },
      ].map(({ heading, rows, empty }, index) => <details className={styles.dealActivity} key={heading}>
        <summary id={index === 0 ? "deal-log-heading" : undefined}>{heading} ({rows.length})</summary>
        {rows.map(entry => <article key={entry.id}><time>{entry.when}</time><span>{entry.type}</span><p>{entry.text}</p></article>)}
        {!rows.length && <p>{empty}</p>}
        {index === 0 && !management && <Link href={"/client-activity?" + new URLSearchParams({ view: "rep", rep: deal.rep, ...(deal.leadId ? { leadId: deal.leadId } : {}) })}>Open Client Activity Log</Link>}
      </details>)}
    </div>
  </section>;
}

function Assessment({ deal, deals, onSelect, management, onNavigate, admitSelection, workspaceTabs }: {
  workspaceTabs: React.ReactNode;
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
  const linkedProfile = deal.leadId ? profiles.find(profile => profile.leadId === deal.leadId) : undefined;
  const legalName = linkedProfile ? linkedProfile.legalName ?? "" : selectedClient.client;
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
  const nameChanged = Boolean(linkedProfile && !legalName.trim());
  const evidenceIssues = [addressChanged ? "Location differs from the Deal record." : "", nameChanged ? "Enter the client legal name in Client Profile." : ""].filter(Boolean);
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
    <header data-crm-hero className={`crm-workspace-hero ${styles.hero}`}>
      <div><span>SITE ASSESSMENT</span><h1>{deal.client}</h1>
        <p>{supplyAddress || "Site address missing from Client Profile"}</p>
        <p>{deal.displayNumber ?? deal.id} · {systemType} · {dealStatusLabel(deal.stage)}{deal.relatedDealId && ` · Previous deal ${deal.relatedDealId}`}</p>
        <p><b>One deal = one site / project.</b> A second address, dwelling or granny flat requires a separate Deal.</p>
      </div>
      <div className={styles.assessmentHeaderActions}>
        <strong className={styles.assessmentStatus} role="status">{ready ? "Ready to generate" : "Inputs required"}</strong>
        <Link href={management ? "/proposal-templates?view=management" : "/proposal-templates"} className={styles.reportPreviewLink} target="_blank" rel="noopener" title="Opens in a new tab">Proposal Templates</Link>
      </div>
    </header>
    {workspaceTabs}
    <section className={styles.assessmentV2}>
    <div className={styles.assessmentTypeSelect}>
      <label><span>Assessment Type</span><select value={category} onChange={(event) => setCategory(event.target.value as AssessmentType)}>{categories.map((item) => <option key={item}>{item}</option>)}</select></label>
      <label><span>System Type</span><select value={systemType} onChange={(event) => setSystemType(event.target.value)}><option>PV Only</option><option>Battery Only</option><option>PV + Battery</option></select></label>
      <label><span>Existing Solar?</span><select value={existingSolar} onChange={(event) => setExistingSolar(event.target.value as ""|"Yes"|"No")}><option value="">Select</option><option>Yes</option><option>No</option></select></label>
    </div>

    <div className={styles.assessmentFoundation}>
      <section className={`${styles.assessmentEvidence} ${styles.uploadPanel}`}><header className={styles.dataUploadHeader}><span>1 · DATA UPLOAD</span><h3>Assessment evidence</h3></header><div className={styles.uploadPair}><label className={styles.uploadBox}><strong>Electricity Bill</strong><span>Billing, usage, NMI and tariff evidence.</span><input type="file" accept=".pdf,image/*" /></label><label className={styles.uploadBox}><strong>Interval Data</strong><span>Upload the interval usage file.</span><input type="file" accept=".csv,.xlsx,.xls,.pdf" /></label><label className={styles.uploadBox}><strong>Meter Board</strong><span>Upload clear meter and switchboard images.</span><input type="file" accept="image/*,.pdf" multiple /></label><label className={styles.uploadBox}><strong>Site Plans</strong><span>Upload plans relevant to layout and assessment.</span><input type="file" accept="image/*,.pdf" multiple /></label></div>{attentionRequired && <div className={styles.repAlert}><strong>ATTENTION REQUIRED · CANNOT GENERATE</strong>{evidenceIssues.map((item) => <span key={item}>{item}</span>)}<button onClick={() => setDifferencesResolved(true)}>Update Deal & Client Profile</button>{management && <div className={styles.overrideControl}><input value={overrideReason} onChange={(event) => setOverrideReason(event.target.value)} placeholder="Management override reason" /><button disabled={!overrideReason.trim()} onClick={() => setDifferencesResolved(true)}>Management Override</button></div>}</div>}</section>

      <section className={styles.assessmentInputs}><header><span>2 · SITE SPECIFICS</span><h3>Site Specifics - Crunch Time</h3></header>
        <details className={styles.savedSite}><summary>Saved site details{!nmi.trim() && " · NMI missing"}</summary>
          <dl>{Object.entries({"NMI":nmi,"Grid provider":selectedClient.gridProvider,"Phase type":selectedClient.phaseType,"Building height":selectedClient.height}).map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value || "Not recorded"}</dd></div>)}</dl>
          <label>Switch deal <select value={deal.id} onChange={event => selectClient(event.target.value)}>{deals.map(item => <option key={item.id} value={item.id}>{item.client} · {item.id}</option>)}</select></label>
        </details><div className={styles.inputTabs}><div><span>Bill Frequency</span>{(["Monthly","Quarterly"] as const).map((item) => <button key={item} aria-pressed={billFrequency === item} className={billFrequency === item ? styles.inputTabActive : ""} onClick={() => setBillFrequency(item)}>{item}</button>)}</div></div><div className={styles.assessmentInputGrid}><label><span>Bill Period Days</span><input type="number" min="1" value={billDays} onChange={(event) => setBillDays(event.target.value)} /></label><label><span>Current Bill Amount ($)</span><input type="number" min="0" value={currentBill} onChange={(event) => setCurrentBill(event.target.value)} /></label><label><span>Grid Import Usage (kWh)</span><input type="number" min="0" value={importedKwh} onChange={(event) => setImportedKwh(event.target.value)} /></label><label><span>Total Usage Charges ($)</span><input type="number" min="0" value={usageCharges} onChange={(event) => setUsageCharges(event.target.value)} /></label><label><span>Supply Charge ($/day)</span><input type="number" min="0" step="0.001" value={supplyCharge} onChange={(event) => setSupplyCharge(event.target.value)} /></label><label className={styles.calculatedField}><span>Calculated Usage Rate</span><strong>{averageUsageRate === null ? "Awaiting bill values" : `$${averageUsageRate.toFixed(4)} / kWh`}</strong><small>Usage charges ÷ imported kWh. Supply charge remains separate.</small></label>{hasPv && <><label><span>Self Consumption (%)</span><input type="number" min="0" max="100" value={selfConsumption} onChange={(event) => setSelfConsumption(event.target.value)} /></label><label><span>System Performance (%)</span><input type="number" min="0" max="100" value={systemPerformance} onChange={(event) => setSystemPerformance(event.target.value)} /></label></>}{hasBattery && <label className={styles.calculatedField}><span>Battery Overflow Export Credit</span><strong>$0.04 / kWh</strong><small>Applied only after battery demand is full and excess energy exports.</small></label>}<label><span>Reserved Input</span><input value={reservedInput} onChange={(event) => setReservedInput(event.target.value)} placeholder="Reserved for the next approved assessment field" /></label></div></section>
    </div>

    {existingSolar === "Yes" && <section className={styles.existingSolarSection}><header><div><span>3 · EXISTING SOLAR</span><h3>Reconstruct the site’s real usage when required.</h3></div></header><div className={styles.existingSolarGrid}><label><span>Existing Solar Size (kW)</span><input type="number" min="0" step="0.1" value={existingSolarSize} onChange={(event) => setExistingSolarSize(event.target.value)} /></label><label><span>Keep or Remove</span><select value={existingSolarAction} onChange={(event) => setExistingSolarAction(event.target.value as ""|"Keep"|"Remove")}><option value="">Select</option><option>Keep</option><option>Remove</option></select></label><label><span>Working?</span><select value={existingSolarCondition} onChange={(event) => setExistingSolarCondition(event.target.value as ""|"Working"|"Not Working")}><option value="">Select</option><option>Working</option><option>Not Working</option></select></label>{removingSolar && <><label><span>Estimated Solar Production (kWh)</span><input type="number" min="0" value={estimatedExistingProduction} onChange={(event) => setEstimatedExistingProduction(event.target.value)} placeholder="From approved production model" /></label><label><span>Net Export (kWh)</span><input type="number" min="0" value={netExport} onChange={(event) => setNetExport(event.target.value)} /></label><article className={styles.usageRebuild}><span>RECONSTRUCTED FULL SITE USAGE</span><strong>{fullSiteUsage.toLocaleString("en-AU")} kWh</strong><small>(Estimated solar production − net export) + current grid import</small></article></>}</div></section>}

    <section className={styles.assumptionSection}><header><div><span>{existingSolar === "Yes" ? "4" : "3"} · ASSESSMENT SETTINGS</span><h3>Azimuth for Assessment & Standard Rate</h3></div><b>10 & 20 YEAR MODEL</b></header><div className={styles.assessmentSettingGrid}><label><span>Azimuth for Assessment (°)</span><input type="number" min="0" max="359" value={azimuth} onChange={(event) => setAzimuth(event.target.value)} placeholder="Enter verified azimuth" /></label><label><span>Standard Rate ($/kWh)</span><input type="number" min="0" step="0.0001" value={standardRate} onChange={(event) => setStandardRate(event.target.value)} placeholder="Enter approved standard rate" /></label></div><div className={styles.assumptionCards}><article><span>Electricity Inflation</span><strong>4.0% yearly</strong></article><article><span>Panel Degradation</span><strong>1.0% year 1</strong><small>0.4% yearly from year 2</small></article><article><span>Export Credit</span><strong>$0.04 / kWh</strong><small>Overflow only</small></article><article><span>Projection Horizons</span><strong>10 & 20 years</strong><small>Generated from verified inputs</small></article></div><aside className={styles.siteDisclaimer}><strong>{category} · REPORT DISCLAIMER</strong><p>{assessmentDisclaimerFor(category)}</p><span>Embedded on every generated image for this assessment type.</span></aside><div className={styles.projectionShell}><span>REPORT OUTPUTS RESERVED</span>{[10,20].map((year) => <article key={year}><b>{year} Years</b><span>Current Bill</span><span>With Solar</span><span>Total Savings</span><strong>Generated report follows after template approval</strong></article>)}</div></section>

    <footer className={styles.assessmentGenerate}><div><strong>{ready ? "ASSESSMENT INPUTS COMPLETE" : "COMPLETE ALL REQUIRED INPUTS"}</strong><span>Generate validates and stores the inputs. It does not promise exact savings until the report model and output template are approved.</span></div><button disabled={!ready} onClick={() => setGenerated(true)}>Generate Assessment</button>{generated && <b>INPUT MODEL GENERATED</b>}<button className={styles.secondaryAction} onClick={() => onNavigate("space")}>Return to Deal Space</button></footer>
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

function ProposalEquipment({system, inventory, selections, disabled, onChange}: {
  system:string; inventory:InventoryItem[]; selections:ProductSelections; disabled:boolean;
  onChange:(next:ProductSelections)=>void;
}) {
  return <div className={styles.equipmentList}>{proposalGroups(system).map(group => {
    const choices = inventory.filter(row => group.categories.includes(row.category));
    const ids = selections[group.name] ?? [""];
    const change = (values:string[]) => onChange({...selections,[group.name]:values});
    return <div key={group.name}>{ids.map((id,index) => {
      const item = choices.find(row => row.id === id);
      const model = item && inventoryModel(item);
      return <div className={styles.equipmentRow} key={index}>
        <label>{group.name}{ids.length > 1 ? " " + (index + 1) : ""}
          <select required disabled={disabled} value={id} onChange={event => change(ids.map((value,i) => i === index ? event.target.value : value))}>
            <option value="">Select {group.name.toLowerCase()}</option>
            {choices.map(row => <option key={row.id} value={row.id}>{row.product} ({row.specification})</option>)}
          </select>
        </label>
        <label>Model No.
          <output aria-live="polite" title={item?.id}>{item ? model || "Not listed (" + item.id + ")" : "\u2014"}</output>
        </label>
        {!disabled && index > 0 && <button type="button" onClick={() => change(ids.filter((_,i) => i !== index))}>Remove</button>}
      </div>;
    })}
    {!disabled && ids.every(Boolean) && <button type="button" onClick={() => change([...ids,""])}>+ Add {group.name.toLowerCase()}</button>}
    </div>;
  })}</div>;
}

type ProposalOption = { id:number; selected:boolean; selections:ProductSelections; packageId?:string; result?:PriceResult; price:string; revisions:number; locked:boolean; managerReview:boolean };

function Proposal({ prices, inventory, deal, onNavigate, onGenerate }: { prices:PriceBasis[]; inventory:InventoryItem[]; deal:Deal; onNavigate:(page:DealPage)=>void; onGenerate:(proposal:ProposalReviewData)=>void }) {
  const startingTemplate = deal.assessmentType === "New Build - Residential" ? proposalTemplates[1] : deal.assessmentType === "SME - Commercial" ? proposalTemplates[2] : deal.assessmentType === "Retail - Commercial" ? proposalTemplates[3] : proposalTemplates[0];
  const [systemType, setSystemType] = useState(deal.system);
  const [options, setOptions] = useState<ProposalOption[]>(Array.from({ length:4 }, (_, index) => ({ id:index + 1, selected:index === 0, selections:{}, price:index === 0 ? String(deal.value) : "", revisions:0, locked:false, managerReview:false })));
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
  const productsFor = (option:ProposalOption) => proposalProducts(systemType, option.selections, inventory);
  const [priceMessage,setPriceMessage] = useState<Record<number,string>>({});
  const [checking,setChecking] = useState(false);
  const basesFor = (option:ProposalOption) => {
    const products = productsFor(option);
    return products.length ? prices.filter(p=>p.system===systemType && (!p.site || p.site===dealClientType(deal)) && matchesProducts(p,products)) : [];
  };
  const inputFor = (option:ProposalOption) => ({
    dealId:deal.id, packageId:option.packageId ?? "", total:moneyCents(option.price),charged:0,included:0,
    productIds:productsFor(option).map(p=>p.id)
  });
  const verify = async (option:ProposalOption, lock:boolean) => {
    if (checking || !basesFor(option).some(p=>p.id===option.packageId)) return;
    setChecking(true);
    try {
      const result = await checkSalePrice(inputFor(option));
      updateOption(option.id,{result});
      setPriceMessage(old=>({...old,[option.id]:result.message}));
      if (result.allowed) {
        if (lock) updateOption(option.id,{locked:true});
        else saveRevision(option);
      }
    } catch {setPriceMessage(old=>({...old,[option.id]:"Unable to verify price. Try again."}));}
    finally {setChecking(false);}
  };
  const saveRevision = (option:ProposalOption) => {
    if (!productsFor(option).length || !(Number(option.price) > 0) || option.locked || option.managerReview) return;
    const revisions = option.revisions + 1;
    updateOption(option.id, { revisions, locked:revisions >= 4, managerReview:revisions >= 4 });
  };

  const understandingComplete = clientRequest.trim().length > 0 && assessmentReason.trim().length > 0 && Boolean(clientType && decisionMaker && template);
  const selectionComplete = selectedOptions.length > 0 && selectedOptions.length <= 4 && selectedOptions.every((option) => option.locked && option.result?.allowed && !option.managerReview && productsFor(option).length > 0);
  const ready = understandingComplete && selectionComplete;
  const visibleProductGroups = [systemType.includes("PV") ? "PV" : "", systemType.includes("Battery") ? "Battery" : "", systemType.includes("Cabinet") ? "Cabinet" : "", systemType.includes("EV") ? "EV Charger" : ""].filter(Boolean);
  const visibleProducts = `${visibleProductGroups.join(" + ")} approved products and packages only`;

  return <section className={styles.proposalPage}><header className={styles.sectionTitle}><div><span>PROPOSAL GENERATION</span><h2>Think first. Build the right proposal second.</h2><p>Build up to four proposal options. Every option keeps its own system, price history and lock.</p></div><b>{ready ? "READY TO GENERATE" : "WORKING DRAFT"}</b></header>
    <aside className={styles.proposalGuidance}><strong>TAKE A MOMENT</strong><span>The proposal should show that you understood the client, assessed the project and chose each option for a reason—not simply that you found a price.</span></aside>
    <section className={styles.systemSelector}><div><span>1 · SELECT SYSTEM TYPE</span><h3>{deal.client}</h3><p>{visibleProducts}</p></div><label><span>System Type</span><select disabled={checking} value={systemType} onChange={(event) => { setPriceMessage({}); setSystemType(event.target.value); setOptions((current) => current.map((option) => ({ ...option, selections:{}, packageId:"",result:undefined, price:"", revisions:0, locked:false, managerReview:false }))); }}><option>PV Only</option><option>Battery Only</option><option>PV + Battery</option><option>PV + EV</option><option>Battery + EV</option><option>Cabinet Only</option><option>EV Only</option><option>Cabinet + PV</option><option>Cabinet + EV</option><option>PV + Battery + EV</option><option>Cabinet + PV + EV</option></select></label><Link href="/">Open Approved Pricing</Link></section>
    <section className={styles.optionSection} inert={checking}><header><div><span>2 · BUILD PROPOSAL OPTIONS</span><h3>Build and select up to four client options</h3></div><b>{selectedOptions.length} / 4 SELECTED</b></header><div className={styles.optionGrid}>{options.map((option) => <article key={option.id} className={`${styles.optionCard} ${option.selected ? styles.optionSelected : ""} ${option.managerReview ? styles.optionEscalated : ""}`}><header><label><input type="checkbox" checked={option.selected} onChange={() => toggleOption(option.id)} /><strong>OPTION {option.id}</strong></label><span>{option.managerReview ? "MANAGER APPROVAL" : option.locked ? "PRICE LOCKED" : `${option.revisions} / 4 REVISIONS`}</span></header>{option.selected && <ProposalEquipment system={systemType} inventory={inventory} selections={option.selections}
      disabled={option.locked || option.managerReview} onChange={selections => {setPriceMessage({}); updateOption(option.id, { selections, packageId:"",result:undefined,price:"",locked:false });}} />}
      {option.selected && productsFor(option).length>0 && <label><span>Approved package</span>
        <select className={styles.priceBasis} disabled={option.locked || option.managerReview} value={option.packageId??""}
          onChange={e=>{const basis=basesFor(option).find(p=>p.id===e.target.value); setPriceMessage({}); updateOption(option.id,{packageId:basis?.id,price:basis?String(basis.full/100):"",result:undefined});}}>
          <option value="">{basesFor(option).length ? "Choose package size" : "No matching approved price"}</option>
          {basesFor(option).map(p=><option key={p.id} value={p.id}>{p.label} / {money.format(p.full/100)}</option>)}
        </select>
      </label>}
      {priceMessage[option.id] && <span role="status">{priceMessage[option.id]}</span>}
      {option.result?.allowed===false && <button type="button" onClick={()=>{
        requestDiscount({input:inputFor(option),rep:deal.rep,client:deal.client,at:new Date().toISOString(),label:basesFor(option).find(p=>p.id===option.packageId)!.label});
        setPriceMessage(old=>({...old,[option.id]:"Sent to Price Approvals. Recheck the price after approval."}));
      }}>Request Manager Discount</button>}<label><span>Proposal Price</span><div className={styles.proposalPriceInput}><b>$</b><input type="number" min="0" value={option.price} onChange={(event) => {setPriceMessage({}); updateOption(option.id, { price:event.target.value, result:undefined,locked:false });}} disabled={!option.selected || !option.packageId || option.locked || option.managerReview} placeholder="Approved price" /></div></label><div className={styles.optionActions}><button type="button" disabled={!option.selected || option.locked || option.managerReview || !option.packageId || !productsFor(option).length || !(Number(option.price) > 0)} onClick={() => void verify(option,false)}>Save Price Revision</button><button type="button" disabled={!option.selected || option.locked || option.managerReview || !option.packageId || !productsFor(option).length || !(Number(option.price) > 0)} onClick={() => void verify(option,true)}>Lock Price</button></div><small>{option.managerReview ? "Four price revisions used. This option is locked and routed to the Sales Manager." : option.locked ? `Locked at ${money.format(Number(option.price))}. Unlocking requires a new controlled revision.` : "The production system counts a revision only after a changed price is successfully saved."}</small></article>)}</div><aside className={styles.revisionRule}><strong>PRICE REVISION AUTOMATION</strong><span>Each option allows four saved price revisions. The fourth revision locks that option and creates a Sales Manager approval task. Draft typing and cancelled changes do not count.</span></aside></section>
    <section className={styles.understandingSection}><header><div><span>3 · SHOW YOUR REASONING</span><h3>Confirm you understood the person and the project.</h3></div><b>{understandingComplete ? "COMPLETE" : "REQUIRED"}</b></header><div className={styles.understandingGrid}><label><span>What has the client asked for?</span><textarea value={clientRequest} onChange={(event) => setClientRequest(event.target.value)} placeholder="Summarise the client's priorities, concerns and requested outcome." /></label><label><span>Assessment Findings & Why These Options</span><textarea value={assessmentReason} onChange={(event) => setAssessmentReason(event.target.value)} placeholder="Explain the relevant findings and why these selected options suit the project." /></label><label><span>Client Buying Style</span><select value={clientType} onChange={(event) => setClientType(event.target.value)}><option value="">Select the client's buying style</option><option>Price Focused</option><option>Quality Focused</option><option>Finance Focused</option><option>Technical / Detail Focused</option><option>Time Sensitive</option><option>Needs Education and Guidance</option><option>Premium / Long-Term Value</option><option>Other</option></select></label><label><span>Person You Are Dealing With</span><select value={decisionMaker} onChange={(event) => setDecisionMaker(event.target.value)}><option value="">Select their role in the decision</option><option>Homeowner / Sole Decision Maker</option><option>Joint Decision Makers</option><option>Family Representative</option><option>Business Owner / Director</option><option>Property or Facility Manager</option><option>Builder / Developer</option><option>Advisor / Influencer</option><option>Other</option></select></label><label><span>Proposal Template</span><select value={template} onChange={(event) => { const next = getProposalTemplate(event.target.value); setTemplate(next.id); setProposalView(next.views[0].id); setSelectedAssessmentPages(next.defaultAssessmentPages); }}>{proposalTemplates.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label><span>Proposal View</span><select value={proposalView} onChange={(event) => setProposalView(event.target.value)}>{getProposalTemplate(template).views.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label></div></section>
    <section className={styles.proposalAssessmentSelector}><header><div><span>4 · SELECT ASSESSMENT PAGES</span><h3>Attach the images that help this client decide.</h3><p>All approved assessment pages remain available. The selected template supplies the recommended starting set.</p></div><Link href="/proposal-templates">Preview Template Library</Link></header><div>{assessmentProposalPages.map((page) => <label key={page} className={selectedAssessmentPages.includes(page) ? styles.selectedAssessmentPage : ""}><input type="checkbox" checked={selectedAssessmentPages.includes(page)} onChange={() => setSelectedAssessmentPages((current) => current.includes(page) ? current.filter((item) => item !== page) : [...current, page])} /><span>{page}</span><b>{selectedAssessmentPages.includes(page) ? "INCLUDED" : "OPTIONAL"}</b></label>)}</div></section>
    <section className={styles.generateSection}><div><span>5 · GENERATE PROPOSAL</span><h3>{ready ? "Your proposal options are ready." : "Complete the thinking and lock every selected price."}</h3><p>{ready ? `${selectedOptions.length} selected option${selectedOptions.length === 1 ? "" : "s"} and ${selectedAssessmentPages.length} assessment page${selectedAssessmentPages.length === 1 ? "" : "s"} will populate View Proposal using the ${getProposalTemplate(template).name} · ${getProposalTemplate(template).views.find((item) => item.id === proposalView)?.name} view.` : "The system will not generate a proposal until the client summary, assessment reasoning, client buying style, decision role, template and selected price locks are complete."}</p></div><button disabled={!ready} onClick={() => { onGenerate({ systemType, template:getProposalTemplate(template).name, proposalView:getProposalTemplate(template).views.find((item) => item.id === proposalView)?.name ?? getProposalTemplate(template).views[0].name, clientType, decisionMaker, clientRequest, assessmentReason, assessmentPages:selectedAssessmentPages, options:selectedOptions.map((option) => ({ id:option.id, configuration:systemType, packageId:option.packageId, priceCheck:option.result,products:productsFor(option), price:Number(option.price) })) }); onNavigate("review"); }}>Generate Proposal</button></section>
    <footer className={styles.stageActions}><button onClick={() => onNavigate("assessment")}>← Review Assessment</button><button onClick={() => onNavigate("workspace")}>Return to Deal</button></footer></section>;
}

function ViewProposal({ deal, proposal, onNavigate }: { deal:Deal; proposal:ProposalReviewData | null; onNavigate:(page:DealPage)=>void }) {
  const review = proposal ?? { systemType:deal.system, template:"Default Proposal", proposalView:"Balanced Default", clientType:"Client buying style appears after generation", decisionMaker:"Decision role appears after generation", clientRequest:"The verified client-request summary will appear here.", assessmentReason:"The rep's assessment findings and reason for each selected option will appear here.", assessmentPages:getProposalTemplate("default").defaultAssessmentPages, options:[] };
  const [activePage, setActivePage] = useState("Options");
  const selectedTemplate = getProposalTemplate(review.template);
  const proposalPages = [...selectedTemplate.corePages.slice(0, 3), ...review.assessmentPages, ...selectedTemplate.corePages.slice(3)];
  return <section className={styles.viewProposalPage}><header className={styles.sectionTitle}><div><span>VIEW PROPOSAL</span><h2>Review the client experience before sending.</h2><p>Check the story, option order, price and wording exactly as the client will receive it.</p></div><b>{proposal ? "GENERATED DRAFT" : "LAYOUT PREVIEW"}</b></header><div className={styles.proposalReviewLayout}><aside className={styles.proposalPageList}><header><span>PROPOSAL PAGES</span><strong>{review.template}</strong></header>{proposalPages.map((item, index) => <button key={item} className={activePage === item ? styles.activeProposalPage : ""} onClick={() => setActivePage(item)}><i>{index + 1}</i><span>{item}</span></button>)}<footer><b>CLIENT CONTEXT</b><span>{review.clientType}</span><span>{review.decisionMaker}</span></footer></aside><section className={styles.proposalCanvas}><header><div><span>YELLO ENERGY GROUP · {activePage.toUpperCase()}</span><h3>{deal.client}</h3><p>{deal.address}</p></div><b>{review.systemType}</b></header>{activePage === "Options" ? <><div className={styles.clientIntent}><article><span>WHAT YOU ASKED FOR</span><p>{review.clientRequest}</p></article><article><span>WHY THESE OPTIONS</span><p>{review.assessmentReason}</p></article></div><div className={styles.proposalOptions}>{review.options.map((option, index) => <article key={option.id} className={index === 0 ? styles.recommendedOption : ""}><span>{index === 0 ? "RECOMMENDED" : `OPTION ${index + 1}`}</span><h4>{option.configuration}</h4>{option.products?.map((product,i) => <p key={i}><b>{product.group}</b> {product.product} ({product.specification})</p>)}<strong>{money.format(option.price)}</strong><small>Approved proposal price · full detail follows in the generated document</small></article>)}</div></> : <div className={styles.pagePlaceholder}><span>{activePage.toUpperCase()}</span><h4>{activePage === "Cover" ? "A clearer energy path for your property." : `${activePage} content preview`}</h4><p>This page will populate from the approved client, assessment, product, pricing and template records. The rep reviews it here before sending.</p></div>}<footer><span>Draft proposal · not yet sent</span><b>Prepared for {deal.client}</b></footer></section><aside className={styles.reviewChecks}><header><span>FINAL REVIEW</span><h3>Before you send</h3></header>{["Client name and address", "Assessment findings", "Selected options", "Locked prices", "Product documents", "Terms and disclaimer"].map((item) => <label key={item}><input type="checkbox" /> {item}</label>)}<button disabled={!proposal}>Send Proposal</button><button onClick={() => onNavigate("proposal")}>Edit Proposal</button><small>{proposal ? "Sending will timestamp the version and start proposal engagement tracking." : "Generate the proposal first. Generate a proposal from this deal to review its approved details."}</small></aside></div></section>;
}

function ConfirmSaleStage({ deal, to, onClose, onConfirm }: {
  deal: Deal; to: DealStatus; onClose: () => void; onConfirm: (stage: DealStage) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [reviewed, setReviewed] = useState(false);
  const [reason, setReason] = useState<DealNurtureReason | "">(deal.stage === "Timeframe" || deal.stage === "No Response" ? deal.stage : "");
  const stage = to === "Deal Nurture" ? reason : to === "Assessment" ? "Project Assessment" : to;
  useEffect(() => { dialog.current?.showModal(); }, []);
  return <dialog ref={dialog} className={styles.saleStageDialog} aria-labelledby="sale-stage-heading" onClose={onClose}>
    <h2 id="sale-stage-heading">{reviewed ? "Confirm Deal Status" : "Review Deal Status"}</h2>
    <p>{deal.client} · {deal.displayNumber ?? deal.id}</p>
    <dl><div><dt>Current Deal Status</dt><dd>{dealStatusWithReason(deal.stage)}</dd></div><div><dt>Proposed Deal Status</dt><dd>{to}</dd></div></dl>
    {to === "Deal Nurture" && <label className={styles.dealStageField}>Nurture Reason
      {reviewed ? <strong>{reason}</strong> : <select value={reason} onChange={event => setReason(event.target.value as DealNurtureReason | "")}>
        <option value="">Select a reason</option>{dealNurtureReasons.map(option => <option key={option}>{option}</option>)}
      </select>}
    </label>}
    {to === "Proposal Sent" && <p>Confirm after the proposal has been sent to the client.</p>}
    {to === "Sale Won" && <p>This deal will appear in Sale Submission.</p>}
    <footer>
      <button type="button" onClick={onClose}>Cancel</button>
      {reviewed ? <button key="confirm" type="button" onClick={() => { if (stage) onConfirm(stage); }}>Confirm status change</button>
        : <button key="review" type="button" disabled={!stage} onClick={() => setReviewed(true)}>Continue to confirmation</button>}
    </footer>
  </dialog>;
}

function SubmitOrder({ deal, onNavigate }: { deal:Deal; onNavigate:(page:DealPage)=>void }) {
  const submissionHref = saleSubmissionHref(deal);
  const checks = ["Verified signed contract", "Final products and quantities", "Approved price locked", "Required documents", "Applicable finance approval", "Rep declaration"];
  return <section className={styles.submitPage}><header className={styles.sectionTitle}><div><span>SUBMIT ORDER</span><h2>One final check before the handover.</h2><p>Submit Order uses the approved signed-sale record and never recreates contractual information.</p></div><b>FINAL GATE</b></header><div className={styles.submitGrid}><section><span>{deal.displayNumber ?? deal.id}</span><h3>{deal.client}</h3><p>{deal.system} · {money.format(deal.value)}</p>{checks.map((check) => <label key={check}><input type="checkbox" /> {check}</label>)}</section><aside><strong>NOT READY YET</strong><p>Complete the signed-contract checks in Sale Submission. Any incomplete item must use Management Approval Submission and remain visible until resolved.</p><button onClick={() => onNavigate("review")}>Review Proposal</button>{submissionHref ? <Link href={submissionHref}>Open Sale Submission</Link> : <p>Set this deal to Sale Won to open Sale Submission.</p>}<button onClick={() => onNavigate("workspace")}>Return to Deal</button></aside></div></section>;
}

function ContactDetails({ deal, labelled = false }: { deal: Deal; labelled?: boolean }) {
  const [open, setOpen] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const location = deal.address && deal.address !== "Address pending" ? deal.address : deal.location === "Location pending" ? "" : deal.location;
  const [copyStatus, setCopyStatus] = useState("");
  const contacts = [
    { label: "Phone", icon: "☎", value: deal.phone, href: "tel:" + deal.phone.replace(/[^+\d]/g, "") },
    { label: "SMS", icon: "▣", value: deal.phone, href: "sms:" + deal.phone.replace(/[^+\d]/g, "") },
    { label: "Email", icon: "✉", value: deal.email, href: "mailto:" + deal.email },
    { label: "Location", icon: "⌖", value: location, href: "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(location) },
  ];
  const contact = contacts.find(item => item.label === open);
  useEffect(() => { if (contact) dialog.current?.showModal(); }, [open]);
  return <div className={styles.contactDetails} aria-label={`Contact details for ${deal.client}`}>
    <div className={labelled ? styles.labelledContactActions : undefined}>{contacts.map(({ label, icon }) => <button key={label} type="button" aria-label={label + " for " + deal.client} title={label}
      aria-haspopup="dialog" onClick={() => { setCopyStatus(""); setOpen(label); }}><span aria-hidden="true">{icon}</span>{labelled && (label === "Phone" ? "Call" : label)}</button>)}</div>
    {contact && <dialog ref={dialog} className={styles.queueDialog} aria-label={contact.label + " for " + deal.client} onClose={() => setOpen(null)}>
      <header><h2>{contact.label}</h2><button type="button" onClick={() => setOpen(null)}>Close</button></header>
      <p>{contact.value || "Not recorded"}</p>
      {contact.value && <button type="button" onClick={async () => {
        try { await navigator.clipboard.writeText(contact.value); setCopyStatus("Copied"); }
        catch { const value = dialog.current?.querySelector("p"); if (value) window.getSelection()?.selectAllChildren(value); setCopyStatus("Text selected. Use Copy on your device."); }
      }}>Copy</button>}
      <span role="status">{copyStatus}</span>
      {contact.value && <a href={contact.href} target={contact.label === "Location" ? "_blank" : undefined} rel={contact.label === "Location" ? "noopener noreferrer" : undefined}>{contact.label === "Phone" ? "Call" : contact.label === "Email" ? "Send email" : contact.label === "SMS" ? "Write SMS" : "Open map"}</a>}
    </dialog>}
  </div>;
}
