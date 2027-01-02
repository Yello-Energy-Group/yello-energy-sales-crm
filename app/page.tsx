"use client";

import { requestDiscount } from "@/lib/pricing/sale-price";
import { CLIENT_TYPE_LABEL } from "@/lib/leads/lead-management";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { CrmSidebarNav } from "@/components/crm-sidebar-nav";
import { currency, type DealQuoteRequest, type DealQuoteResponse, type LowerPriceReason, type PricePackage, type PricingPrerequisites, type RepExtra, type RepPricelistResponse, type RepPricingOptionsResponse, type RoofType, type SiteType, type SystemType } from "@/lib/pricelist-data";
import { businessTypes, dwellingTypes, heightTypes, includesBattery, includesPv, isResidentialSite, phaseTypes, roofTypes, siteTypes, systemTypes } from "@/lib/pricing/prerequisite-rules";
import { siteFileKind, siteFileNamingExample } from "@/lib/pricing/site-file-rules";
import { checkReviewResponse, ReviewAccessError } from "@/lib/hosting/browser-admission";
import { signInPath } from "@/lib/hosting/profile";

const formatKw = (value: number) => value.toFixed(2);
const formatCapacity = (value: number | undefined) => value === undefined ? "—" : Number(value.toFixed(2)).toString();
const previewDeals = [{ id: "preview-residential", name: "Preview Residential Client" }, { id: "preview-commercial", name: "Preview Commercial Client" }];
const lowerPriceReasons: LowerPriceReason[] = ["Price Match", "Referral Chain", "Friends", "Repeat Client", "Other"];
const repPricingCategories = [
  { label: "PV - Residential", site: "Residential", system: "PV" },
  { label: "PV - Commercial", site: "Commercial", system: "PV" },
  { label: "Battery Only", site: "Residential", system: "Battery" },
  { label: "Battery Only C&I", site: "Commercial", system: "C&I" },
  { label: "Combo - Residential", site: "Residential", system: "PV + Battery" },
  { label: "Combo - Commercial", site: "Commercial", system: "PV + Battery" },
  { label: "Combo - C&I", site: "Commercial", system: "C&I" },
] as const;
const weeklyMotivations = [
  ["Let's go.", "Get them."],
  ["Own the day.", "Win the week."],
  ["Clear plan.", "Confident close."],
  ["Every call.", "One step closer."],
  ["Big energy.", "Better results."],
] as const;

function currentMotivation() {
  const today = new Date();
  const week = Math.floor(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()) / 604800000);
  return weeklyMotivations[Math.abs(week) % weeklyMotivations.length];
}

function SearchIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m21 21-4.35-4.35m2.35-5.65a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z" /></svg>; }
function ArrowIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14m-5-5 5 5-5 5" /></svg>; }
function SparkIcon() { return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2 1.8 6.2L20 10l-6.2 1.8L12 18l-1.8-6.2L4 10l6.2-1.8L12 2Zm7 14 .8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8L19 16Z" /></svg>; }

async function postQuote(body: DealQuoteRequest) {
  const response = await fetch("/api/deal-quote", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  checkReviewResponse(response);
  if (response.status >= 500) throw new Error("Approved pricing is temporarily unavailable. Please contact management.");
  const data = await response.json();
  if (!response.ok) throw new Error(data.error ?? "Unable to price this configuration");
  return data as DealQuoteResponse;
}

async function loadPricing<T>(path: string) {
  const response = await fetch(path, { cache: "no-store" });
  checkReviewResponse(response);
  if (!response.ok) throw new Error("Approved pricing is temporarily unavailable. Please contact management.");
  return response.json() as Promise<T>;
}

function PricingFailure({ error }: { error: Error }) {
  return <>{error.message}{error instanceof ReviewAccessError && error.kind === "inactive" && <> <a href={signInPath}>Sign in again</a></>}</>;
}

function PackageCard({ item, selected, onToggle, onBuild }: { item: PricePackage; selected: boolean; onToggle: () => void; onBuild: () => void }) {
  return <article className={`package-card ${selected ? "selected" : ""}`}>
    <div className="package-topline"><span className="category-label">{item.category}</span><span className="availability"><i />{item.availability}</span></div>
    <div className="package-heading"><div className="brand-mark">{item.brand.slice(0, 1)}</div><div><h3>{item.productFamily === "Battery" ? `${formatCapacity(item.batterySizeKwh)} kWh` : `${formatKw(item.systemSizeKw)} kW`} {item.brand}</h3><p>{item.productFamily === "PV" ? `${item.panelCount} × ${item.panelWattage}W panels` : item.productFamily === "Battery" ? `${item.batteryCount} battery units` : `${item.panelCount} panels + ${formatCapacity(item.batterySizeKwh)} kWh ${item.batteryBrand}`}</p></div></div>
    <div className="spec-grid"><div><span>{item.productFamily === "PV + Battery" ? "Battery" : item.productFamily === "Battery" ? "Battery brand" : "Inverter"}</span><strong>{item.productFamily === "PV + Battery" ? item.batteryBrand : item.inverterBrand}</strong></div><div><span>Configuration</span><strong>{item.inverter}{item.productFamily === "PV + Battery" ? ` · ${formatCapacity(item.batterySizeKwh)} kWh` : ""}</strong></div></div>
    <div className="price-row"><div><span>Approved price</span><strong>{currency.format(item.approvedPrice)}</strong></div></div>
    <div className="card-actions">{item.productFamily === "PV" ? <button className="upgrade-button" onClick={onBuild}><SparkIcon /> Upgrade</button> : <span className="source-chip"><i /> Approved source price</span>}<button className={selected ? "selected-button" : "compare-button"} onClick={onToggle}>{selected ? "Selected" : "Compare"}</button></div>
  </article>;
}

export default function Home() {
  const [pricingCategory, setPricingCategory] = useState("");
  const [dealId, setDealId] = useState("");
  const [clientName, setClientName] = useState("");
  const [siteType, setSiteType] = useState<SiteType | "">("");
  const [systemType, setSystemType] = useState<SystemType | "">("");
  const [dwellingType, setDwellingType] = useState("");
  const [phaseType, setPhaseType] = useState("");
  const [roofType, setRoofType] = useState<RoofType | "">("");
  const [height, setHeight] = useState("");
  const [siteFiles, setSiteFiles] = useState<File[]>([]);
  const [siteFileError, setSiteFileError] = useState("");
  const [prerequisites, setPrerequisites] = useState<PricingPrerequisites | null>(null);
  const [packages, setPackages] = useState<PricePackage[]>([]);
  const [pricingOptions, setPricingOptions] = useState<RepPricingOptionsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<Error | null>(null);
  const [query, setQuery] = useState("");
  const [systemSizeFilter, setSystemSizeFilter] = useState("");
  const [preferredPanelId, setPreferredPanelId] = useState("");
  const [preferredInverterId, setPreferredInverterId] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [showComparison, setShowComparison] = useState(false);
  const [builderOpen, setBuilderOpen] = useState(false);
  const [focusExtras, setFocusExtras] = useState(false);
  const [basePackageId, setBasePackageId] = useState("");
  const [customSize, setCustomSize] = useState("");
  const [panelOptionId, setPanelOptionId] = useState("");
  const [inverterOptionId, setInverterOptionId] = useState("");
  const [extraQuantities, setExtraQuantities] = useState<Record<string, number>>({});
  const [quote, setQuote] = useState<DealQuoteResponse | null>(null);
  const [quoteError, setQuoteError] = useState<Error | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [inFlightQuotes, setInFlightQuotes] = useState(0);
  const quoteAttempt = useRef(0);
  const lowerPriceRevision = useRef(0);
  const quoteAccessDenied = useRef(false);
  const [discountSent,setDiscountSent]=useState(false);
  const [requestedPrice, setRequestedPrice] = useState("");
  const [lowerPriceReason, setLowerPriceReason] = useState<LowerPriceReason | "">("");
  const [lowerPriceOtherReason, setLowerPriceOtherReason] = useState("");
  const [proposalOpen, setProposalOpen] = useState(false);
  const [retailer, setRetailer] = useState("");
  const [nmi, setNmi] = useState("");
  const [gridProvider, setGridProvider] = useState("");
  const [connectionType, setConnectionType] = useState("");
  const [pvDesignName, setPvDesignName] = useState("");
  const [batteryLocationName, setBatteryLocationName] = useState("");
  const [siteLegendsName, setSiteLegendsName] = useState("");
  const [meterPicsName, setMeterPicsName] = useState("");
  const [proposalReady, setProposalReady] = useState(false);
  const motivation = useMemo(currentMotivation, []);

  useEffect(() => {
    if (!prerequisites) return;
    let active = true;
    setLoading(true); setLoadError(null);
    const params = new URLSearchParams({ dealId: prerequisites.dealId, siteType: prerequisites.siteType, systemType: prerequisites.systemType, dwellingType: prerequisites.dwellingType, phaseType: prerequisites.phaseType, roofType: prerequisites.roofType, height: prerequisites.height, checksDone: "true" });
    if (prerequisites.batteryBrand) params.set("batteryBrand", prerequisites.batteryBrand);
    Promise.all([
      loadPricing<RepPricelistResponse>(`/api/pricelist?${params}`),
      loadPricing<RepPricingOptionsResponse>(`/api/pricing-options?${params}`),
    ]).then(([prices, options]) => { if (active) { setPackages(prices.packages); setPricingOptions(options); } })
      .catch((error) => { if (active) setLoadError(error instanceof ReviewAccessError ? error : new Error("Approved pricing is temporarily unavailable. Please contact management.")); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [prerequisites]);

  const basePackage = packages.find((item) => item.id === basePackageId);
  const systemSizes = useMemo(() => [...new Set(packages.map((item) => item.systemSizeKw))].sort((a, b) => a - b), [packages]);
  const filtered = useMemo(() => {
    const search = query.trim().toLowerCase();
    return packages.filter((item) => {
      const inSize = !systemSizeFilter || item.systemSizeKw === Number(systemSizeFilter);
      const searchable = `${item.brand} ${item.systemSizeKw} ${item.inverterBrand} ${item.inverter} ${item.batteryBrand ?? ""} ${item.batterySizeKwh ?? ""}`.toLowerCase();
      return inSize && (!search || searchable.includes(search));
    });
  }, [packages, query, systemSizeFilter]);
  const compared = selected.map((id) => packages.find((item) => item.id === id)).filter(Boolean) as PricePackage[];
  const compatibleInverters = pricingOptions?.inverterOptions.filter((item) => item.sizeKw === Number(basePackage?.inverter.split("-")[0])) ?? [];
  const extraGroups = useMemo(() => {
    const groups = new Map<string, RepExtra[]>();
    for (const extra of pricingOptions?.extras ?? []) groups.set(extra.category, [...(groups.get(extra.category) ?? []), extra]);
    return [...groups.entries()];
  }, [pricingOptions]);

  function buildRequest(includeRequestedPrice = false): DealQuoteRequest | null {
    if (!basePackageId || !prerequisites) return null;
    const desiredSystemSizeKw = customSize.trim() ? Number(customSize) : undefined;
    return { prerequisites, basePackageId, desiredSystemSizeKw, panelOptionId: panelOptionId || undefined, inverterOptionId: inverterOptionId || undefined, extras: Object.entries(extraQuantities).map(([id, quantity]) => ({ id, quantity })), requestedPrice: includeRequestedPrice && requestedPrice ? Number(requestedPrice) : undefined, lowerPriceReason: includeRequestedPrice && lowerPriceReason ? lowerPriceReason : undefined, lowerPriceOtherReason: includeRequestedPrice && lowerPriceReason === "Other" ? lowerPriceOtherReason : undefined };
  }

  async function requestQuote(request: DealQuoteRequest, attempt: number, checkingLowerPrice = false) {
    if (quoteAccessDenied.current || attempt !== quoteAttempt.current) return;
    setInFlightQuotes((count) => count + 1);
    setQuoteLoading(true);
    setQuoteError(null);
    const revision = lowerPriceRevision.current;
    const isCurrent = () => attempt === quoteAttempt.current && (!checkingLowerPrice || revision === lowerPriceRevision.current);
    try {
      const result = await postQuote(request);
      if (isCurrent()) setQuote(result);
    } catch (error) {
      if (error instanceof ReviewAccessError && !quoteAccessDenied.current) {
        quoteAccessDenied.current = true;
        quoteAttempt.current += 1;
        setQuoteLoading(false);
        setQuote(null);
        setQuoteError(error);
        setProposalOpen(false);
        setProposalReady(false);
        return;
      }
      if (!isCurrent()) return;
      if (!checkingLowerPrice) setQuote(null);
      setQuoteError(error instanceof Error ? error : new Error(checkingLowerPrice ? "Unable to check price" : "Unable to calculate price"));
    } finally {
      setInFlightQuotes((count) => count - 1);
      if (attempt === quoteAttempt.current) setQuoteLoading(false);
    }
  }

  useEffect(() => {
    const attempt = ++quoteAttempt.current;
    const request = quoteAccessDenied.current ? null : buildRequest();
    if (!request) {
      setQuote(null);
      setQuoteLoading(false);
      return;
    }
    setQuoteLoading(true);
    const timer = window.setTimeout(() => void requestQuote(request, attempt), 180);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [basePackageId, customSize, panelOptionId, inverterOptionId, extraQuantities, prerequisites]);

  function toggleCompare(id: string) { setSelected((current) => current.includes(id) ? current.filter((item) => item !== id) : current.length >= 5 ? current : [...current, id]); }
  function openBuilder(item?: PricePackage, extrasFirst = false) {
    if (quoteAccessDenied.current) return;
    const sizeMatched = systemSizeFilter ? packages.find((entry) => entry.systemSizeKw === Number(systemSizeFilter)) : undefined;
    const preferred = item ?? sizeMatched ?? packages.find((entry) => entry.brand === "Talesun" && entry.systemSizeKw >= 10 && entry.inverter.endsWith("1P")) ?? packages[0];
    if (!preferred) return;
    const chosenInverter = pricingOptions?.inverterOptions.find((entry) => entry.id === preferredInverterId);
    const matchingInverter = chosenInverter?.sizeKw === Number(preferred.inverter.split("-")[0]) ? preferredInverterId : "";
    setBasePackageId(preferred.id); setCustomSize(""); setPanelOptionId(preferred.category === "Residential PV" ? preferredPanelId : ""); setInverterOptionId(matchingInverter); setExtraQuantities({}); setQuote(null); setQuoteError(null); setRequestedPrice(""); setFocusExtras(extrasFirst); setBuilderOpen(true);
  }
  function openCustom() { if (prerequisites?.systemType && prerequisites.systemType !== "PV") { window.location.href = "/quick-price"; return; } openBuilder(); setCustomSize("11.2"); }
  function toggleExtra(extra: RepExtra) {
    invalidateLowerPrice();
    setExtraQuantities((current) => {
      if (current[extra.id]) { const next = { ...current }; delete next[extra.id]; return next; }
      const quantity = extra.unit === "panel" ? quote?.panelCount ?? basePackage?.panelCount ?? 1 : extra.defaultQuantity;
      return { ...current, [extra.id]: quantity };
    });
  }
  function invalidateLowerPrice() {
    setDiscountSent(false);
    lowerPriceRevision.current += 1;
    setQuote((current) => current?.priceProtection ? { ...current, priceProtection: undefined } : current);
  }

  function checkProtectedPrice() {
    const request = buildRequest(true);
    if (request && requestedPrice) void requestQuote(request, ++quoteAttempt.current, true);
  }

  function retryQuote() {
    const request = buildRequest();
    if (request) void requestQuote(request, ++quoteAttempt.current);
  }

  const residentialSite = siteType ? isResidentialSite(siteType) : false;
  const siteSystemMismatch = Boolean(systemType === "C&I" && siteType && residentialSite);
  const prerequisitesReady = Boolean(dealId && siteType && systemType && dwellingType.trim() && phaseType.trim() && roofType && height.trim() && !siteSystemMismatch);
  function startPricing() {
    if (!prerequisitesReady || !siteType || !systemType) return;
    setPrerequisites({ dealId, siteType, systemType, dwellingType: dwellingType.trim(), phaseType: phaseType.trim(), roofType: roofType as RoofType, height: height.trim(), checksDone: true });
    setPackages([]); setPricingOptions(null); setSelected([]); setQuote(null); setBasePackageId(""); setExtraQuantities({});
  }
  function acceptSiteFiles(files: FileList | null) {
    const incoming = Array.from(files ?? []);
    const accepted = incoming.filter((file) => siteFileKind(clientName, file.name));
    const rejected = incoming.filter((file) => !siteFileKind(clientName, file.name));
    setSiteFiles((current) => [...current, ...accepted].filter((file, index, all) => all.findIndex((item) => item.name === file.name && item.size === file.size) === index));
    setSiteFileError(rejected.length ? `${rejected.map((file) => file.name).join(", ")} not added. Rename each file using ${siteFileNamingExample(clientName)}.` : "");
  }
  function changePrerequisites() {
    setPrerequisites(null); setPackages([]); setPricingOptions(null); setSelected([]); setQuote(null); setBuilderOpen(false); setProposalOpen(false);
  }
  const quotePending = quoteLoading || inFlightQuotes > 0;
  const gridApprovalsReady = Boolean(retailer.trim() && nmi.trim() && gridProvider.trim() && connectionType.trim());
  const pvDesignRequired = prerequisites ? includesPv(prerequisites.systemType) : false;
  const proposalDocumentsReady = Boolean(siteLegendsName && (!pvDesignRequired || pvDesignName));

  return <main className="pricing-app">
    <aside className="pricing-sidebar"><div className="pricing-side-logo"><Image src="/yello-energy-group-logo.jpg" alt="Yello Energy Group" width={529} height={139} priority /></div><CrmSidebarNav active="pricing" view="rep" /></aside>
    <section className="pricing-workspace"><header className="topbar"><nav aria-label="Pricing navigation"><a className="active" href="#pricing">Pricing</a><a href="#custom" onClick={(event) => { event.preventDefault(); openCustom(); }}>Custom PV</a><a href="#extras" onClick={(event) => { event.preventDefault(); openBuilder(undefined, true); }}>Extras</a><a href="/stc-calculator">Calculators</a></nav><div className="profile"><span>JR</span><div><strong>Jack Rep</strong><small>Sales representative</small></div></div></header>
<fieldset className="rep-pricing-categories"><legend>Rep pricing categories</legend>
              {repPricingCategories.map(category => <button type="button" key={category.label} aria-pressed={pricingCategory === category.label} onClick={() => {
                if (prerequisites) changePrerequisites();
                setPricingCategory(category.label);
                if (siteType !== category.site) setDwellingType("");
                setSiteType(category.site);
                setSystemType(category.system);
              }}>{category.label}</button>)}
            </fieldset>
    {!prerequisites ? <section className="prerequisite-shell" id="pricing">
      <div className="prerequisite-card">
        <div className="prerequisite-copy"><div className="eyebrow"><span /> This week at Yello</div><h1>{motivation[0]}<br /><mark>{motivation[1]}</mark></h1><p>Tell us what you’re working on and we’ll take you straight to the right approved pricing.</p><div className="weekly-badge">Your weekly boost</div></div>
        <div className="prerequisite-form">
          <section className="project-requirements">
            <div className="section-title project-label"><span>Project Requirement</span><strong>Let’s set up your job</strong></div>
            
            <div className="project-requirements-grid">
              <div className="prerequisite-step"><b>1</b><label><span>Client Name <em>*</em></span><input list="preview-deals" value={clientName} onChange={(event) => { const nextName = event.target.value; const deal = previewDeals.find((item) => item.name.toLowerCase() === nextName.trim().toLowerCase()); setClientName(nextName); setDealId(deal?.id ?? ""); setSiteFiles([]); setSiteFileError(""); }} placeholder="Type your client’s name" autoComplete="off" /><datalist id="preview-deals">{previewDeals.map((item) => <option value={item.name} key={item.id} />)}</datalist><small>{dealId ? "Ready — client selected" : "Choose a client from your Deals board"}</small></label></div>
              <div className="prerequisite-step"><b>2</b><label><span>System Type <em>*</em></span><select value={systemType} onChange={(event) => { setPricingCategory(""); setSystemType(event.target.value as SystemType | ""); }}><option value="">Choose a system</option>{systemTypes.map((item) => <option key={item}>{item}</option>)}</select><small>Choose one system for this price</small></label></div>
              <div className="prerequisite-step"><b>3</b><label><span>{CLIENT_TYPE_LABEL} <em>*</em></span><select value={siteType} onChange={(event) => { setPricingCategory(""); setSiteType(event.target.value as SiteType | ""); setDwellingType(""); }}><option value="">Choose the site</option>{siteTypes.map((item) => <option key={item}>{item}</option>)}</select><small>Residential or commercial</small></label></div>
              <div className="prerequisite-step"><b>4</b><label><span>Building Type <em>*</em></span><select value={dwellingType} onChange={(event) => setDwellingType(event.target.value)} disabled={!siteType}><option value="">{siteType ? "Choose the building" : "Select Client Type first"}</option>{siteType === "Residential" ? dwellingTypes.map((item) => <option key={item}>{item}</option>) : siteType === "Commercial" ? businessTypes.map((item) => <option key={item}>{item}</option>) : null}</select><small>{siteType === "Residential" ? "Choose the residential title" : siteType === "Commercial" ? "Choose the business premises" : "This will open after Client Type"}</small></label></div>
            </div>
            {siteSystemMismatch && <div className="requirement-warning">C&amp;I pricing is available for Commercial sites only.</div>}
          </section>
          <div className="site-information-heading"><div className="section-title"><span>Site Information</span><strong>Add the essentials you already know</strong></div></div>
          <div className="site-information-grid">
            <label className="site-file-field"><span>Upload Files <em>Optional</em></span><div className={`site-file-drop ${!dealId ? "disabled" : ""}`}><input type="file" multiple disabled={!dealId} accept=".pdf,.jpg,.jpeg,.png,.heic" onChange={(event) => { acceptSiteFiles(event.target.files); event.target.value = ""; }} /><strong>{dealId ? "+ Add bills or meter photos" : "Select your client first"}</strong><small>{dealId ? siteFileNamingExample(clientName) : "We’ll check the filenames for you"}</small></div>{siteFiles.length > 0 && <div className="site-file-list">{siteFiles.map((file) => <button type="button" key={`${file.name}-${file.size}`} onClick={() => setSiteFiles((current) => current.filter((item) => item !== file))}>{file.name}<span>×</span></button>)}</div>}{siteFileError && <small className="site-file-error">{siteFileError}</small>}</label>
            <label><span>Phase Type <em>*</em></span><select value={phaseType} onChange={(event) => setPhaseType(event.target.value)}><option value="">Choose the phase</option>{phaseTypes.map((item) => <option key={item}>{item}</option>)}</select></label>
            <label><span>Roof Type <em>*</em></span><select value={roofType} onChange={(event) => setRoofType(event.target.value as RoofType | "")}><option value="">Choose the roof</option>{roofTypes.map((item) => <option key={item}>{item}</option>)}</select></label>
            <label><span>Height <em>*</em></span><select value={height} onChange={(event) => setHeight(event.target.value)}><option value="">Choose the height</option>{heightTypes.map((item) => <option key={item}>{item}</option>)}</select></label>
          </div>
          <button className="open-pricelist-button" disabled={!prerequisitesReady} onClick={startPricing}>Show my approved prices <ArrowIcon /></button>
          <div className="prerequisite-rules"><span>We’ll match the right residential or commercial prices.</span><span>Your system choice keeps products and extras relevant.</span><span>Required details protect you from the wrong price.</span><span>Your optional files stay linked to this client.</span></div>
        </div>
      </div>
    </section> : <section className="page-shell" id="pricing">
      <div className="prerequisite-summary">{pricingCategory && <div><span>Pricing category</span><strong>{pricingCategory}</strong></div>}<div><span>Client Name</span><strong>{clientName}</strong></div><div><span>{CLIENT_TYPE_LABEL}</span><strong>{prerequisites.siteType}</strong></div><div><span>System Type</span><strong>{prerequisites.systemType}</strong></div><div><span>Roof Type</span><strong>{prerequisites.roofType}</strong></div><button onClick={changePrerequisites}>Change requirements</button></div>
      <div className="eyebrow"><span /> Approved sales pricing</div>
      <div data-crm-hero className="crm-workspace-hero hero-row"><div><h1>Price it fast.<br /><mark>Close it boldly.</mark></h1><p>Choose an approved package, compare the options and take non-standard combinations to the controlled Quick Price Calc.</p><div className="hero-actions"><button onClick={openCustom}><SparkIcon /> {prerequisites.systemType === "PV" ? "Build custom PV" : "Quick Price Calc"}</button>{prerequisites.systemType === "PV" && <button className="extras-shortcut" onClick={() => openBuilder(undefined, true)}>+ Add extras</button>}</div></div><aside className="review-card"><span>Live pricing</span><strong>{prerequisites.systemType} is approved</strong><p>Every lower-price request is checked privately against GP Protection.</p><div className="pulse-line"><i /> Source verified</div></aside></div>
      <div className="status-strip" aria-label="Pricing category status"><div className="status-item ready"><span>PV</span><div><strong>Solar systems</strong><small>Approved & ready</small></div></div><div className="status-item custom"><span>NEW</span><div><strong>Custom pricing</strong><small>Quick Price Calc</small></div></div><div className="status-item ready"><span>BAT</span><div><strong>Battery systems</strong><small>Approved & ready</small></div></div><div className="status-item ready"><span>COM</span><div><strong>PV + battery</strong><small>Approved & ready</small></div></div></div>
      <section className="catalogue"><div className="catalogue-heading"><div><h2>Approved pricelist</h2><p>{filtered.length} approved packages available</p></div><div className="source-chip"><i /> Verified pricing source</div></div>
        <div className="filters quick-filters">
          <label className="search-box"><SearchIcon /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search approved packages…" /></label>
          <select value={systemSizeFilter} onChange={(event) => setSystemSizeFilter(event.target.value)} aria-label="System size"><option value="">{prerequisites.systemType === "Battery" ? "Battery size" : "System size"}</option>{systemSizes.map((item) => <option value={item} key={item}>{formatKw(item)} {prerequisites.systemType === "Battery" ? "kWh" : "kW"}</option>)}</select>
          {prerequisites.systemType === "PV" && <select value={preferredPanelId} onChange={(event) => setPreferredPanelId(event.target.value)} aria-label="Preferred panel">
            <option value="">Preset panel — {isResidentialSite(prerequisites.siteType) ? "Talesun 450W" : "Trina 500W"}</option>
          </select>}
          {prerequisites.systemType === "PV" && <select value={preferredInverterId} onChange={(event) => setPreferredInverterId(event.target.value)} aria-label="Preferred inverter">
            <option value="">Preset inverter</option>
          </select>}
          <button className="top-extras-button" onClick={() => prerequisites.systemType === "PV" ? openBuilder(undefined, true) : window.location.href = "/quick-price"}>+ {prerequisites.systemType === "PV" ? "Extras" : "Custom price"}</button>
        </div>
        {loading ? <div className="empty"><h3>Loading approved pricing</h3><p>Checking the current pricing source.</p></div> : loadError ? <div className="empty"><h3>{loadError instanceof ReviewAccessError && loadError.kind === "excluded" ? "Access denied" : "Pricing unavailable"}</h3><p><PricingFailure error={loadError} /></p></div> : filtered.length ? <div className="package-grid">{filtered.map((item) => <PackageCard key={item.id} item={item} selected={selected.includes(item.id)} onToggle={() => toggleCompare(item.id)} onBuild={() => openBuilder(item)} />)}</div> : <div className="empty"><h3>No approved packages found</h3><p>Try another system size, brand or inverter search.</p></div>}
      </section>
    </section>}
    {selected.length > 0 && !quote && <div className="compare-tray"><div><span>{selected.length}</span><p><strong>Systems selected</strong><small>{selected.length < 5 ? `Choose up to ${5 - selected.length} more` : "Comparison is full"}</small></p></div><button onClick={() => setShowComparison(true)}>Compare systems <ArrowIcon /></button></div>}
    {quoteError && !builderOpen && <div role="alert"><p><PricingFailure error={quoteError} /></p>
      {!quote && !(quoteError instanceof ReviewAccessError) && basePackage && <button type="button" onClick={() => setBuilderOpen(true)}>Edit deal</button>}
    </div>}
    {quote && !builderOpen && <div className="deal-bar"><div><small>Current deal</small><strong>{formatKw(quote.systemSizeKw)} kW {quote.panelBrand} · {currency.format(quote.priceProtection?.approvedPrice ?? quote.totalPrice)}</strong></div><button onClick={() => setBuilderOpen(true)}>Edit deal</button><button className="proposal-button" onClick={() => setProposalOpen(true)} disabled={quotePending}>Generate proposal <ArrowIcon /></button></div>}
    {showComparison && <div className="modal-backdrop" role="presentation" onMouseDown={() => setShowComparison(false)}><section className="comparison-modal" role="dialog" aria-modal="true" onMouseDown={(event) => event.stopPropagation()}><div className="modal-heading"><div><span>Side-by-side</span><h2>System comparison</h2></div><button onClick={() => setShowComparison(false)}>×</button></div><div className="comparison-grid">{compared.map((item) => <article key={item.id}><span>{item.brand}</span><h3>{item.productFamily === "Battery" ? `${formatCapacity(item.batterySizeKwh)} kWh` : `${formatKw(item.systemSizeKw)} kW`}</h3><strong>{currency.format(item.approvedPrice)}</strong><dl>{item.panelCount && <div><dt>Panels</dt><dd>{item.panelCount}{item.panelWattage ? ` × ${item.panelWattage}W` : " panels"}</dd></div>}{item.batterySizeKwh && <div><dt>Battery</dt><dd>{item.batteryBrand} · {formatCapacity(item.batterySizeKwh)} kWh</dd></div>}<div><dt>Inverter</dt><dd>{item.inverterBrand}</dd></div><div><dt>Setup</dt><dd>{item.inverter}</dd></div></dl><button onClick={() => toggleCompare(item.id)}>Remove</button></article>)}</div></section></div>}
    {builderOpen && <div className="builder-backdrop"><section className="deal-builder" role="dialog" aria-modal="true" aria-label="Build deal">
      <header className="builder-header"><div><span>Deal builder</span><h2>Build the complete price</h2><p>Package, upgrades and extras in one protected total.</p></div><button aria-label="Close deal builder" onClick={() => setBuilderOpen(false)}>×</button></header>
      <div className="builder-body">
        <section className="builder-section hot"><div className="step-number">1</div><div className="section-content"><h3>Choose the starting package</h3><select value={basePackageId} onChange={(event) => { invalidateLowerPrice(); setBasePackageId(event.target.value); setPanelOptionId(""); setInverterOptionId(""); }}><option value="">Select approved package</option>{packages.map((item) => <option value={item.id} key={item.id}>{formatKw(item.systemSizeKw)} kW · {item.brand} · {item.inverterBrand} {item.inverter} · {currency.format(item.approvedPrice)}</option>)}</select><div className="custom-size-row"><label><span>Custom system size</span><input type="number" min="1" step="0.05" value={customSize} onChange={(event) => { invalidateLowerPrice(); setCustomSize(event.target.value); }} placeholder={basePackage ? `${formatKw(basePackage.systemSizeKw)} kW package size` : "e.g. 11.20"} /></label><small>Leave blank to keep the package size. The system calculates an achievable panel quantity.</small></div></div></section>
        <section className="builder-section"><div className="step-number">2</div><div className="section-content"><h3>Upgrade the equipment</h3>{basePackage?.category === "Residential PV" ? <div className="upgrade-grid"><label><span>Panel brand</span><select value={panelOptionId} onChange={(event) => { invalidateLowerPrice(); setPanelOptionId(event.target.value); }}><optgroup label="Preset"><option value="">Preset — {basePackage?.brand} {basePackage?.panelWattage}W</option></optgroup><optgroup label="Upgrades">{pricingOptions?.panelOptions.filter((item) => item.brand !== basePackage?.brand).map((item) => <option value={item.id} key={item.id}>Upgrade — {item.brand} {item.wattage}W</option>)}</optgroup></select></label><label><span>Inverter</span><select value={inverterOptionId} onChange={(event) => { invalidateLowerPrice(); setInverterOptionId(event.target.value); }}><optgroup label="Preset"><option value="">Preset — {basePackage?.inverterBrand} {basePackage?.inverter}</option></optgroup><optgroup label="Upgrades">{compatibleInverters.map((item) => <option value={item.id} key={item.id}>Upgrade — {item.label} · +{currency.format(item.priceAdjustment)}</option>)}</optgroup></select>{compatibleInverters.length === 0 && <small>No approved inverter upgrade for this size.</small>}</label></div> : <div className="safe-note">Commercial panel changes remain unavailable until their approved upgrade table is complete.</div>}{quote && <div className="configuration-strip"><strong>{quote.panelCount} × {quote.panelWattage}W {quote.panelBrand}</strong><span>{formatKw(quote.systemSizeKw)} kW actual size</span><span>{quote.inverterBrand} {quote.inverter}</span></div>}</div></section>
        <section className={`builder-section extras-section ${focusExtras ? "attention" : ""}`}><div className="step-number">3</div><div className="section-content"><h3>Choose extras</h3><p className="section-intro">Tick what the job needs. The approved amount is added immediately.</p><div className="extra-groups">{extraGroups.map(([group, extras]) => <div className="extra-group" key={group}><h4>{group}</h4>{extras.map((extra) => { const checked = Boolean(extraQuantities[extra.id]); return <div className={`extra-option ${checked ? "checked" : ""}`} key={extra.id}><label><input type="checkbox" checked={checked} onChange={() => toggleExtra(extra)} /><span className="fake-check">✓</span><span><strong>{extra.name}</strong><small>{extra.description}</small></span><b>{currency.format(extra.price)}{extra.unit !== "job" ? ` / ${extra.unit}` : ""}</b></label>{checked && extra.unit !== "job" && <input className="quantity-input" aria-label={`${extra.name} quantity`} type="number" min="1" max="500" value={extraQuantities[extra.id]} onChange={(event) => { invalidateLowerPrice(); setExtraQuantities((current) => ({ ...current, [extra.id]: Math.max(1, Number(event.target.value) || 1) })); }} />}</div>; })}</div>)}</div></div></section>
        <section className="builder-section protect"><div className="step-number">4</div><div className="section-content"><h3>Need a lower price?</h3><p className="section-intro">Enter the customer price and the reason. GP Protection approves safe prices without showing protected margins.</p><div className="lower-price-fields"><div className="price-check"><span>$</span><input type="number" min="1" value={requestedPrice} onChange={(event) => { invalidateLowerPrice(); setRequestedPrice(event.target.value); }} placeholder={quote ? String(quote.totalPrice) : "Customer price"} /></div><select value={lowerPriceReason} onChange={(event) => { invalidateLowerPrice(); setLowerPriceReason(event.target.value as LowerPriceReason | ""); setLowerPriceOtherReason(""); }}><option value="">Reason for lower price</option>{lowerPriceReasons.map((item) => <option key={item}>{item}</option>)}</select>{lowerPriceReason === "Other" && <input value={lowerPriceOtherReason} onChange={(event) => { invalidateLowerPrice(); setLowerPriceOtherReason(event.target.value); }} placeholder="Give the reason" />}<button onClick={checkProtectedPrice} disabled={!requestedPrice || !lowerPriceReason || (lowerPriceReason === "Other" && !lowerPriceOtherReason.trim()) || quotePending || quoteError instanceof ReviewAccessError}>Check price</button></div>{quote?.priceProtection && <div className={`protection-result ${quote.priceProtection.status}`}><strong>{quote.priceProtection.status === "approved" ? "Approved" : "Not approved"}</strong><span>{quote.priceProtection.message}</span>{quote.priceProtection.status==="blocked" && <button type="button" disabled={discountSent} onClick={()=>{
        const request=buildRequest(true);
        if(!request?.requestedPrice) return;
        requestDiscount({client:clientName,rep:request.prerequisites.dealId,at:new Date().toISOString(),label:quote.panelBrand+" "+quote.systemSizeKw+" kW / "+quote.inverterBrand+" "+quote.inverter,quote:request,
          input:{dealId:request.prerequisites.dealId,packageId:quote.packageId,total:Math.round(request.requestedPrice*100),charged:Math.round(quote.extrasTotal*100),included:0,productIds:[]}});
        setDiscountSent(true);
      }}>{discountSent?"Sent to Price Approvals":"Request Manager Discount"}</button>}</div>}</div></section>
      </div>
      <footer className="builder-total"><div className="total-breakdown"><span>Package <b>{quote ? currency.format(quote.packagePrice) : "—"}</b></span><span>Upgrades <b>{quote ? currency.format(quote.panelAdjustment + quote.inverterAdjustment) : "—"}</b></span><span>Extras <b>{quote ? currency.format(quote.extrasTotal) : "—"}</b></span></div><div className="grand-total"><small>Total deal price</small><strong>{quoteLoading ? "Calculating…" : quote ? currency.format(quote.priceProtection?.approvedPrice ?? quote.totalPrice) : "—"}</strong>{quoteError && <em><PricingFailure error={quoteError} /></em>}{quoteError && !quote && !(quoteError instanceof ReviewAccessError) && <button type="button" onClick={retryQuote} disabled={quotePending}>Retry quote</button>}</div><button onClick={() => { setBuilderOpen(false); setProposalOpen(true); }} disabled={!quote || quotePending || Boolean(requestedPrice && (quote.priceProtection?.status !== "approved" || quote.priceProtection.requestedPrice !== Number(requestedPrice)))}>Generate proposal <ArrowIcon /></button></footer>
    </section></div>}
    {proposalOpen && quote && prerequisites && <div className="modal-backdrop"><section className="proposal-modal proposal-workflow" role="dialog" aria-modal="true"><div className="modal-heading"><div><span>Proposal handoff</span><h2>Complete proposal requirements</h2></div><button onClick={() => { setProposalOpen(false); setProposalReady(false); }}>×</button></div><div className="proposal-client"><div><span>Client Name</span><strong>{clientName}</strong></div><div><span>Deal source</span><strong>Deals board</strong></div><p>Customer contact and site details will flow from the selected CRM record.</p></div><div className="proposal-workflow-grid"><div className="proposal-summary"><span>Approved deal</span><h3>{formatKw(quote.systemSizeKw)} kW {quote.panelBrand}</h3><strong>{currency.format(quote.priceProtection?.approvedPrice ?? quote.totalPrice)}</strong><p>{quote.panelCount} × {quote.panelWattage}W panels<br />{quote.inverterBrand} {quote.inverter}<br />{quote.selectedExtras.length} selected extras</p></div><div className="proposal-requirements"><section><div className="group-label"><span>Group 4</span><strong>Grid Approvals</strong></div><div className="proposal-field-grid"><label><span>Retailer *</span><input value={retailer} onChange={(event) => { setRetailer(event.target.value); setProposalReady(false); }} /></label><label><span>NMI *</span><input value={nmi} onChange={(event) => { setNmi(event.target.value); setProposalReady(false); }} /></label><label><span>Grid Provider *</span><input value={gridProvider} onChange={(event) => { setGridProvider(event.target.value); setProposalReady(false); }} /></label><label><span>Connection Type *</span><input value={connectionType} onChange={(event) => { setConnectionType(event.target.value); setProposalReady(false); }} /></label></div></section><section><div className="group-label"><span>Group 10</span><strong>Documents</strong></div><div className="document-grid">{pvDesignRequired && <label><span>PV Design *</span><input type="file" accept=".pdf,.png,.jpg,.jpeg" onChange={(event) => { setPvDesignName(event.target.files?.[0]?.name ?? ""); setProposalReady(false); }} /><b>{pvDesignName || "Choose file"}</b></label>}{includesBattery(prerequisites.systemType) && <label><span>Battery Location</span><input type="file" accept=".pdf,.png,.jpg,.jpeg" onChange={(event) => { setBatteryLocationName(event.target.files?.[0]?.name ?? ""); setProposalReady(false); }} /><b>{batteryLocationName || "Optional"}</b></label>}<label><span>Site Legends *</span><input type="file" accept=".pdf,.png,.jpg,.jpeg" onChange={(event) => { setSiteLegendsName(event.target.files?.[0]?.name ?? ""); setProposalReady(false); }} /><b>{siteLegendsName || "Choose file"}</b></label><label><span>Meter Pics</span><input type="file" accept=".pdf,.png,.jpg,.jpeg" onChange={(event) => { setMeterPicsName(event.target.files?.[0]?.name ?? ""); setProposalReady(false); }} /><b>{meterPicsName || "Optional"}</b></label></div></section><button className="prepare-proposal-button" disabled={!gridApprovalsReady || !proposalDocumentsReady} onClick={() => setProposalReady(true)}>Prepare proposal</button>{proposalReady && <div className="proposal-ready"><strong>Proposal data ready</strong><span>Client, approved pricing, Group 4 and required Group 10 documents are ready for Aaina’s template connection.</span></div>}</div></div></section></div>}
    </section>
  </main>;
}
