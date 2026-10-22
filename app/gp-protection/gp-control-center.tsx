"use client";

import { FormEvent, ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { CalculatorShell } from "@/components/calculator-shell";
import styles from "./gp-protection.module.css";

export type GpControlRow = {
  id: string; sourceSheet: string; sourceRow: number; productType: string; siteType: string; brands: string[]; brand: string; sizeLabel: string; sizeValue: number | null; sizeUnit: string; configuration: string;
  inventoryCost: number | null; electricianCost: number | null; technicianCost: number | null; commsCost: number | null; otherDirectCost: number | null; directCost: number | null; rebateValue: number | null; netCost: number | null;
  fullPrice: number | null; fullGp: number | null; fullPercent: number | null; repPrice: number | null; repGp: number | null; repPercent: number | null; minimumPrice: number | null; minimumGp: number | null; minimumPercent: number | null;
};

export type InventoryCommsCoverage = {
  inventoryProductId: string;
  productType: string;
  brand: string;
  product: string;
  specification: string;
  lastUpdated: string;
};

type WorkspaceTab = "gp" | "inventory" | "contractors" | "technicians" | "comms" | "stc" | "activity";
type ActivityLogTab = "all" | "gp" | "inventory" | "contractors" | "technicians" | "comms" | "stc";
type ClientTypeFilter = "Residential" | "Commercial" | "Business PRCs";
type EditableField = "inventoryCost" | "electricianCost" | "technicianCost" | "otherDirectCost" | "rebateValue" | "fullPrice" | "repPrice" | "minimumPrice";
type RowOverride = Partial<Record<EditableField, number>> & { commsRate?: number; updatedOn: string };
type ActivityEntry = { id: string; occurredAt: string; actor: string; rowId: string; packageName: string; source: string; field: string; previousValue: number; newValue: number };
type ContractorRate = { id: string; contractorId: string; contractor: string; sourceName: string; trade: string; rateBasis: string; service: string; rate: number | null; updatedOn: string | null; source: string };
type ContractorActivity = { id: string; occurredAt: string; actor: string; contractor: string; service: string; action: string; previousValue: number | null; newValue: number | null };
type TechnicianRate = { id: string; name: string; employment: "Salary" | "Day Rate"; annualSalary: number | null; dayRateExGst: number | null; gstApplies: boolean; days: number; updatedOn: string | null };
type TechnicianActivity = { id: string; occurredAt: string; actor: string; technician: string; action: string; previousValue: string; newValue: string };

const money = new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD", maximumFractionDigits: 0 });
const moneyPrecise = new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const number = new Intl.NumberFormat("en-AU", { maximumFractionDigits: 2 });
const dateTime = new Intl.DateTimeFormat("en-AU", { dateStyle: "medium", timeStyle: "short", timeZone: "Australia/Sydney" });
const dateOnly = new Intl.DateTimeFormat("en-AU", { dateStyle: "medium", timeZone: "Australia/Sydney" });
const OVERRIDE_KEY = "yello-gp-control-overrides-v1";
const ACTIVITY_KEY = "yello-gp-control-activity-v1";
const CONTRACTOR_RATE_KEY = "yello-contractor-rates-v1";
const CONTRACTOR_ACTIVITY_KEY = "yello-contractor-activity-v1";
const TECHNICIAN_RATE_KEY = "yello-technician-rates-v1";
const TECHNICIAN_ACTIVITY_KEY = "yello-technician-activity-v1";
const TECHNICIAN_TEAM_KEY = "yello-technician-teams-v1";
const fieldLabels: Record<EditableField, string> = { inventoryCost: "Inventory / Materials", electricianCost: "Contractor / Electrician", technicianCost: "Technician", otherDirectCost: "Other Direct Cost", rebateValue: "STC / PRC Retained", fullPrice: "Full GP Price", repPrice: "Rep GP Price", minimumPrice: "Minimum GP Price" };

const contractorServices = ["Base Rate (Battery)", "DC to Battery", "Cable Run Over 5m", "Backup", "Smart Meter - Second", "Install Smoke Alarm", "Install Bollard", "Fireproof Sheeting", "Battery >25 kWh / kWh", "Pavers", "AC Isolator"];
function contractorRows(contractorId: string, contractor: string, sourceName: string, trade: string, sourceRow: number | null, rates: Array<number | null>): ContractorRate[] {
  return contractorServices.map((service, index) => ({
    id: `${contractorId}-${index}`,
    contractorId,
    contractor,
    sourceName,
    trade,
    rateBasis: "Per Job",
    service,
    rate: rates[index] ?? null,
    updatedOn: null,
    source: sourceRow ? `True Expense File 26 (5) · Contractor Rates row ${sourceRow}` : "Awaiting management rate entry",
  }));
}
const initialContractorRates: ContractorRate[] = [
  ...contractorRows("CON-007", "Matt", "Mathew", "Solar", 5, [1100, 550, 40, 250, 150, 250, 150, 120, 17, 100, 100]),
  ...contractorRows("CON-006", "Scott", "Scott", "Battery", 4, [1100, 500, 50, 700, 150, 250, 150, 120, 17, 50, 100]),
  ...contractorRows("PENDING-JAMES", "James", "James", "Rate details pending", null, contractorServices.map(() => null)),
];
const initialTechnicianRates: TechnicianRate[] = [
  { id: "anil", name: "Anil", employment: "Salary", annualSalary: 92000, dayRateExGst: null, gstApplies: false, days: 5, updatedOn: null },
  { id: "vinus", name: "Vinus", employment: "Salary", annualSalary: 90000, dayRateExGst: null, gstApplies: false, days: 5, updatedOn: null },
  { id: "john", name: "John", employment: "Day Rate", annualSalary: null, dayRateExGst: 350, gstApplies: true, days: 1, updatedOn: null },
  { id: "new-guy", name: "New Guy", employment: "Day Rate", annualSalary: null, dayRateExGst: 350, gstApplies: true, days: 1, updatedOn: null },
  { id: "kush", name: "Kush", employment: "Day Rate", annualSalary: null, dayRateExGst: 350, gstApplies: false, days: 1, updatedOn: null },
  { id: "stevan", name: "Stevan", employment: "Day Rate", annualSalary: null, dayRateExGst: 400, gstApplies: false, days: 1, updatedOn: null },
];

function calculateRow(base: GpControlRow, override?: RowOverride): GpControlRow & { updatedOn: string; commsRate: number; fullComms: number | null; repComms: number | null; minimumComms: number | null } {
  const row = { ...base, ...(override ?? {}) };
  const commsRate = override?.commsRate ?? 4;
  const commissionFor = (price: number | null) => price === null ? null : Number((price * commsRate / 100).toFixed(2));
  const fullComms = commissionFor(row.fullPrice), repComms = commissionFor(row.repPrice), minimumComms = commissionFor(row.minimumPrice);
  const fixedCosts = [row.inventoryCost, row.electricianCost, row.technicianCost, row.otherDirectCost];
  const knownFixedCost = fixedCosts.every((value) => value !== null) ? fixedCosts.reduce<number>((total, value) => total + Number(value), 0) : null;
  const sourceFixedCost = row.directCost !== null && base.commsCost !== null ? row.directCost - base.commsCost : null;
  const fixedCost = knownFixedCost ?? sourceFixedCost;
  const directFor = (commission: number | null) => fixedCost !== null && commission !== null ? fixedCost + commission : null;
  const netFor = (commission: number | null) => { const total = directFor(commission); return total !== null && row.rebateValue !== null ? total - row.rebateValue : null; };
  const fullDirectCost = directFor(fullComms), fullNetCost = netFor(fullComms), repNetCost = netFor(repComms), minimumNetCost = netFor(minimumComms);
  const gp = (price: number | null, tierNetCost: number | null) => price !== null && tierNetCost !== null ? price - tierNetCost : null;
  const percent = (price: number | null, value: number | null) => price && value !== null ? Number(((value / price) * 100).toFixed(1)) : null;
  const fullGp = gp(row.fullPrice, fullNetCost), repGp = gp(row.repPrice, repNetCost), minimumGp = gp(row.minimumPrice, minimumNetCost);
  return { ...row, commsCost: fullComms, fullComms, repComms, minimumComms, commsRate, directCost: fullDirectCost, netCost: fullNetCost, fullGp, repGp, minimumGp, fullPercent: percent(row.fullPrice, fullGp), repPercent: percent(row.repPrice, repGp), minimumPercent: percent(row.minimumPrice, minimumGp), updatedOn: override?.updatedOn ?? "2026-10-20T00:00:00+11:00" };
}

function formatValue(value: number | null) { return value === null ? "Source link required" : money.format(value); }
function optionKey(row: GpControlRow) { return `${row.sizeUnit}:${row.sizeValue}:${row.sizeLabel}`; }
function rowMatchesClientType(row: GpControlRow, clientTypes: ClientTypeFilter[]) {
  return clientTypes.some((type) => type === "Residential" ? row.siteType.includes("Residential") : row.siteType.includes("Business"));
}

export function GpProtectionCalculator({ rows, inventoryCommsCoverage, sourceVersion, sourceUpdatedOn }: { rows: GpControlRow[]; inventoryCommsCoverage: InventoryCommsCoverage[]; sourceVersion: string; sourceUpdatedOn: string }) {
  const productOptions = useMemo(() => ["Battery", "PV", "PV + Battery", "Cabinet Storage"], []);
  const brandOptions = useMemo(() => [...new Set([...rows.flatMap((row) => row.brands), ...inventoryCommsCoverage.map((item) => item.brand)])].sort(), [inventoryCommsCoverage, rows]);
  const sizeOptions = useMemo(() => Array.from(new Map(rows.map((row) => [optionKey(row), { key: optionKey(row), label: row.sizeLabel, value: row.sizeValue ?? 0, unit: row.sizeUnit }])).values()).sort((a, b) => a.unit.localeCompare(b.unit) || a.value - b.value), [rows]);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("gp");
  const [draftProducts, setDraftProducts] = useState(productOptions), [draftBrands, setDraftBrands] = useState(brandOptions), [draftSizes, setDraftSizes] = useState(sizeOptions.map((item) => item.key));
  const [appliedProducts, setAppliedProducts] = useState(productOptions), [appliedBrands, setAppliedBrands] = useState(brandOptions), [appliedSizes, setAppliedSizes] = useState(sizeOptions.map((item) => item.key));
  const [draftClientTypes, setDraftClientTypes] = useState<ClientTypeFilter[]>(["Residential"]), [appliedClientTypes, setAppliedClientTypes] = useState<ClientTypeFilter[]>(["Residential"]);
  const [overrides, setOverrides] = useState<Record<string, RowOverride>>({});
  const [activity, setActivity] = useState<ActivityEntry[]>([]);
  const [contractorActivity, setContractorActivity] = useState<ContractorActivity[]>([]);
  const [technicianActivity, setTechnicianActivity] = useState<TechnicianActivity[]>([]);
  const [activityLogTab, setActivityLogTab] = useState<ActivityLogTab>("all");
  const [editingId, setEditingId] = useState<string | null>(null), [editStep, setEditStep] = useState<1 | 2>(1), [editError, setEditError] = useState("");
  const [editValues, setEditValues] = useState<Record<EditableField, string>>({ inventoryCost: "", electricianCost: "", technicianCost: "", otherDirectCost: "", rebateValue: "", fullPrice: "", repPrice: "", minimumPrice: "" });
  const [commissionEditingId, setCommissionEditingId] = useState<string | null>(null), [commissionRateDraft, setCommissionRateDraft] = useState("4"), [commissionStep, setCommissionStep] = useState<1 | 2>(1), [commissionError, setCommissionError] = useState("");
  const [rebateEditingId, setRebateEditingId] = useState<string | null>(null), [rebateDraft, setRebateDraft] = useState(""), [rebateStep, setRebateStep] = useState<1 | 2>(1), [rebateError, setRebateError] = useState("");
  const [showAddProduct, setShowAddProduct] = useState(false);
  const availableBrandOptions = useMemo(() => {
    const allowedProducts = draftProducts.length === productOptions.length ? productOptions : draftProducts;
    return [...new Set([...rows.filter((row) => allowedProducts.includes(row.productType)).flatMap((row) => row.brands), ...inventoryCommsCoverage.filter((item) => allowedProducts.includes(item.productType)).map((item) => item.brand)])].sort();
  }, [draftProducts, inventoryCommsCoverage, productOptions, rows]);
  const availableSizeOptions = useMemo(() => {
    const allowedProducts = draftProducts.length === productOptions.length ? productOptions : draftProducts;
    const keys = new Set(rows.filter((row) => allowedProducts.includes(row.productType)).map(optionKey));
    return sizeOptions.filter((item) => keys.has(item.key));
  }, [draftProducts, productOptions, rows, sizeOptions]);

  function loadActivityLogs() {
    try {
      setActivity(JSON.parse(localStorage.getItem(ACTIVITY_KEY) ?? "[]"));
      setContractorActivity(JSON.parse(localStorage.getItem(CONTRACTOR_ACTIVITY_KEY) ?? "[]"));
      setTechnicianActivity(JSON.parse(localStorage.getItem(TECHNICIAN_ACTIVITY_KEY) ?? "[]"));
    } catch { /* fail safely to empty audit views */ }
  }

  useEffect(() => { try { setOverrides(JSON.parse(localStorage.getItem(OVERRIDE_KEY) ?? "{}")); loadActivityLogs(); } catch { /* fail safely to controlled source */ } }, []);
  const calculatedRows = useMemo(() => rows.map((row) => calculateRow(row, overrides[row.id])), [rows, overrides]);
  const visibleRows = useMemo(() => calculatedRows.filter((row) => appliedProducts.includes(row.productType) && row.brands.some((brand) => appliedBrands.includes(brand)) && appliedSizes.includes(optionKey(row)) && (activeTab !== "stc" || rowMatchesClientType(row, appliedClientTypes)) && (activeTab !== "stc" || !appliedClientTypes.includes("Business PRCs") || row.productType !== "PV")).sort((a, b) => a.productType.localeCompare(b.productType) || (a.sizeValue ?? 0) - (b.sizeValue ?? 0) || a.brand.localeCompare(b.brand)), [activeTab, appliedBrands, appliedClientTypes, appliedProducts, appliedSizes, calculatedRows]);
  const visibleMissingCoverage = useMemo(() => inventoryCommsCoverage.filter((item) => appliedProducts.includes(item.productType) && appliedBrands.includes(item.brand) && !calculatedRows.some((row) => row.productType === item.productType && row.brands.includes(item.brand))).sort((a, b) => a.brand.localeCompare(b.brand) || a.product.localeCompare(b.product)), [appliedBrands, appliedProducts, calculatedRows, inventoryCommsCoverage]);
  const editingRow = editingId ? calculatedRows.find((row) => row.id === editingId) ?? null : null;
  const commissionEditingRow = commissionEditingId ? calculatedRows.find((row) => row.id === commissionEditingId) ?? null : null;
  const rebateEditingRow = rebateEditingId ? calculatedRows.find((row) => row.id === rebateEditingId) ?? null : null;

  function toggle(value: string, values: string[], setter: (next: string[]) => void) { setter(values.includes(value) ? values.filter((item) => item !== value) : [...values, value]); }
  function selectProduct(value: string) { const productRows = rows.filter((row) => row.productType === value); const nextBrands = [...new Set([...productRows.flatMap((row) => row.brands), ...inventoryCommsCoverage.filter((item) => item.productType === value).map((item) => item.brand)])].sort(); const nextSizeKeys = new Set(productRows.map(optionKey)); const nextSizes = sizeOptions.filter((item) => nextSizeKeys.has(item.key)).map((item) => item.key); setDraftProducts([value]); setDraftBrands(nextBrands); setDraftSizes(nextSizes); }
  function selectAllProducts() { setDraftProducts(productOptions); setDraftBrands(brandOptions); setDraftSizes(sizeOptions.map((item) => item.key)); }
  function selectBrand(value: string) { setDraftBrands(draftBrands.length === availableBrandOptions.length ? [value] : draftBrands.includes(value) && draftBrands.length === 1 ? draftBrands : draftBrands.includes(value) ? draftBrands.filter((item) => item !== value) : [...draftBrands, value]); }
  function selectSize(value: string) { setDraftSizes(draftSizes.length === availableSizeOptions.length ? [value] : draftSizes.includes(value) && draftSizes.length === 1 ? draftSizes : draftSizes.includes(value) ? draftSizes.filter((item) => item !== value) : [...draftSizes, value]); }
  function selectClientType(value: string) { setDraftClientTypes([value as ClientTypeFilter]); }
  function applySearch(event: FormEvent) { event.preventDefault(); const products = draftProducts.length ? draftProducts : productOptions; const productRows = rows.filter((row) => products.includes(row.productType)); const brands = activeTab === "stc" ? [...new Set([...productRows.flatMap((row) => row.brands), ...inventoryCommsCoverage.filter((item) => products.includes(item.productType)).map((item) => item.brand)])] : draftBrands.length ? draftBrands : [...new Set([...productRows.flatMap((row) => row.brands), ...inventoryCommsCoverage.filter((item) => products.includes(item.productType)).map((item) => item.brand)])]; const relevantSizeKeys = new Set(productRows.map(optionKey)); const sizes = activeTab === "stc" ? sizeOptions.filter((item) => relevantSizeKeys.has(item.key)).map((item) => item.key) : draftSizes.length ? draftSizes : sizeOptions.filter((item) => relevantSizeKeys.has(item.key)).map((item) => item.key); setAppliedProducts(products); setAppliedBrands(brands); setAppliedSizes(sizes); if (activeTab === "stc") setAppliedClientTypes(draftClientTypes.length ? draftClientTypes : ["Residential"]); }
  function clearSearch() { setDraftProducts([]); setDraftBrands([]); setDraftSizes([]); setAppliedProducts([]); setAppliedBrands([]); setAppliedSizes([]); setDraftClientTypes([]); setAppliedClientTypes([]); }
  function openWorkspaceTab(tab: WorkspaceTab) { if (tab === "activity") loadActivityLogs(); setActiveTab(tab); }
  function openEditor(row: ReturnType<typeof calculateRow>) { setEditingId(row.id); setEditStep(1); setEditError(""); setEditValues(Object.fromEntries((Object.keys(fieldLabels) as EditableField[]).map((field) => [field, row[field] === null ? "" : String(row[field])])) as Record<EditableField, string>); }
  function reviewChanges() { const parsed = Object.fromEntries((Object.keys(fieldLabels) as EditableField[]).map((field) => [field, Number(editValues[field])])) as Record<EditableField, number>; if (Object.values(parsed).some((value) => !Number.isFinite(value) || value < 0)) { setEditError("Every pricing input requires a valid amount of zero or greater."); return; } if (!(parsed.fullPrice >= parsed.repPrice && parsed.repPrice >= parsed.minimumPrice)) { setEditError("Full GP Price must be at least Rep GP Price, and Rep GP Price must be at least Minimum GP Price."); return; } setEditError(""); setEditStep(2); }
  function confirmChanges() { if (!editingRow) return; const occurredAt = new Date().toISOString(); const changed = (Object.keys(fieldLabels) as EditableField[]).map((field) => ({ field, previousValue: Number(editingRow[field] ?? 0), newValue: Number(editValues[field]) })).filter((change) => change.previousValue !== change.newValue); const nextOverride = { ...(overrides[editingRow.id] ?? {}), ...Object.fromEntries((Object.keys(fieldLabels) as EditableField[]).map((field) => [field, Number(editValues[field])])), updatedOn: occurredAt } as RowOverride; const nextOverrides = { ...overrides, [editingRow.id]: nextOverride }; const nextActivity = [...changed.map((change, index) => ({ id: `${occurredAt}-${index}-${editingRow.id}`, occurredAt, actor: "Vick · Management", rowId: editingRow.id, packageName: `${editingRow.productType} · ${editingRow.brand} · ${editingRow.sizeLabel}`, source: editingRow.sourceSheet, field: fieldLabels[change.field], previousValue: change.previousValue, newValue: change.newValue })), ...activity]; setOverrides(nextOverrides); setActivity(nextActivity); localStorage.setItem(OVERRIDE_KEY, JSON.stringify(nextOverrides)); localStorage.setItem(ACTIVITY_KEY, JSON.stringify(nextActivity)); setEditingId(null); }
  function openCommissionEditor(row: ReturnType<typeof calculateRow>) { setCommissionEditingId(row.id); setCommissionRateDraft(String(row.commsRate)); setCommissionStep(1); setCommissionError(""); }
  function reviewCommission() { const rate = Number(commissionRateDraft); if (!Number.isFinite(rate) || rate < 0 || rate > 100) { setCommissionError("Enter a valid Comms rate between 0% and 100%."); return; } setCommissionError(""); setCommissionStep(2); }
  function confirmCommission() { if (!commissionEditingRow) return; const occurredAt = new Date().toISOString(); const commsRate = Number(commissionRateDraft); const newComms = commissionEditingRow.fullPrice === null ? 0 : Number((commissionEditingRow.fullPrice * commsRate / 100).toFixed(2)); const nextOverride: RowOverride = { ...(overrides[commissionEditingRow.id] ?? {}), commsRate, updatedOn: occurredAt }; const nextOverrides = { ...overrides, [commissionEditingRow.id]: nextOverride }; const nextActivity: ActivityEntry[] = [{ id: `${occurredAt}-comms-${commissionEditingRow.id}`, occurredAt, actor: "Vick · Management", rowId: commissionEditingRow.id, packageName: `${commissionEditingRow.productType} · ${commissionEditingRow.brand} · ${commissionEditingRow.sizeLabel}`, source: commissionEditingRow.sourceSheet, field: `Comms Rate ${commissionEditingRow.commsRate}% → ${commsRate}%`, previousValue: commissionEditingRow.commsCost ?? 0, newValue: newComms }, ...activity]; setOverrides(nextOverrides); setActivity(nextActivity); localStorage.setItem(OVERRIDE_KEY, JSON.stringify(nextOverrides)); localStorage.setItem(ACTIVITY_KEY, JSON.stringify(nextActivity)); setCommissionEditingId(null); }
  function openRebateEditor(row: ReturnType<typeof calculateRow>) { setRebateEditingId(row.id); setRebateDraft(row.rebateValue === null ? "" : String(row.rebateValue)); setRebateStep(1); setRebateError(""); }
  function reviewRebate() { const value = Number(rebateDraft); if (rebateDraft.trim() === "" || !Number.isFinite(value) || value < 0) { setRebateError("Enter a valid retained STC / PRC value of zero or greater."); return; } setRebateError(""); setRebateStep(2); }
  function confirmRebate() { if (!rebateEditingRow) return; const occurredAt = new Date().toISOString(); const rebateValue = Number(rebateDraft); const nextOverride: RowOverride = { ...(overrides[rebateEditingRow.id] ?? {}), rebateValue, updatedOn: occurredAt }; const nextOverrides = { ...overrides, [rebateEditingRow.id]: nextOverride }; const nextActivity: ActivityEntry[] = [{ id: `${occurredAt}-rebate-${rebateEditingRow.id}`, occurredAt, actor: "Vick · Management", rowId: rebateEditingRow.id, packageName: `${rebateEditingRow.productType} · ${rebateEditingRow.brand} · ${rebateEditingRow.sizeLabel}`, source: rebateEditingRow.sourceSheet, field: fieldLabels.rebateValue, previousValue: rebateEditingRow.rebateValue ?? 0, newValue: rebateValue }, ...activity]; setOverrides(nextOverrides); setActivity(nextActivity); localStorage.setItem(OVERRIDE_KEY, JSON.stringify(nextOverrides)); localStorage.setItem(ACTIVITY_KEY, JSON.stringify(nextActivity)); setRebateEditingId(null); }

  const tabs: { id: WorkspaceTab; label: string }[] = [{ id: "gp", label: "GP Price Build" }, { id: "inventory", label: "Inventory" }, { id: "contractors", label: "Contractors" }, { id: "technicians", label: "Technicians" }, { id: "comms", label: "Comms" }, { id: "stc", label: "STC / PRC" }, { id: "activity", label: "Activity Logs" }];
  return <CalculatorShell active="gp-protection" title="GP Protection" eyebrow="ADMINISTRATOR ONLY" description="One controlled pricing row links Inventory, Labour, Comms and STC/PRC to Full, Rep and Minimum GP." showCalculatorTabs={false} accessLabel="Administrator">
    <nav className={styles.controlTabs} aria-label="GP control sections">{tabs.map((tab) => <button key={tab.id} type="button" className={activeTab === tab.id ? styles.activeTab : ""} onClick={() => openWorkspaceTab(tab.id)}>{tab.label}</button>)}</nav>
    {activeTab !== "activity" && activeTab !== "contractors" && activeTab !== "technicians" && <form className={`${styles.multiSearch} ${activeTab === "stc" ? styles.stcSearch : ""}`} onSubmit={applySearch}><FilterGroup title="Product Type" options={productOptions.map((value) => ({ key: value, label: value === "PV + Battery" ? "PV+Battery" : value }))} selected={draftProducts} onSelect={selectProduct} onSelectAll={selectAllProducts} single />{activeTab === "stc" ? <FilterGroup title="Client Type" options={[{ key: "Residential", label: "Residential" }, { key: "Commercial", label: "Commercial" }, { key: "Business PRCs", label: "Business PRCs" }]} selected={draftClientTypes} onSelect={selectClientType} onSelectAll={() => setDraftClientTypes(["Residential"])} single showAll={false} /> : <><FilterGroup title="Brand" options={availableBrandOptions.map((value) => ({ key: value, label: value }))} selected={draftBrands} onSelect={selectBrand} onSelectAll={() => setDraftBrands(availableBrandOptions)} emptyLabel="Select a Product Type with available brands" /><FilterGroup title="Size" options={availableSizeOptions.map((value) => ({ key: value.key, label: value.label }))} selected={draftSizes} onSelect={selectSize} onSelectAll={() => setDraftSizes(availableSizeOptions.map((item) => item.key))} emptyLabel="Select a Product Type with available sizes" /></>}<div className={styles.searchActions}><button type="submit">Submit</button><button type="button" onClick={clearSearch}>Clear</button></div></form>}
    <section className={styles.register}>
      <header className={styles.registerHeader}>
        <div><span>CONTROLLED PRICING REGISTER</span><h2>{tabs.find((tab) => tab.id === activeTab)?.label}</h2><p>{activeTab === "activity" ? `${activity.length + contractorActivity.length + technicianActivity.length} append-only entries across the whole GP Protection workspace` : activeTab === "contractors" ? "Contractor expenses, effective dates and protected changes" : activeTab === "technicians" ? "Technician rates and editable team labour cost" : activeTab === "comms" ? "Comms derives from each out-of-pocket GP price · Management only" : `${visibleRows.length} matching pricing rows`}</p></div>
        <div><span>Source updated</span><strong>{dateOnly.format(new Date(`${sourceUpdatedOn}T12:00:00+11:00`))}</strong><small>{sourceVersion}</small></div>
      </header>
      {activeTab === "gp" && <GpTable rows={visibleRows} openEditor={openEditor} onAddProduct={() => setShowAddProduct(true)} />}
      {activeTab === "inventory" && <SourceTable title="Inventory / Materials" field="inventoryCost" rows={visibleRows} openEditor={openEditor} />}
      {activeTab === "contractors" && <ContractorRateRegister />}
      {activeTab === "technicians" && <TechnicianRateRegister />}
      {activeTab === "comms" && <CommsTable rows={visibleRows} missingCoverage={visibleMissingCoverage} openEditor={openCommissionEditor} />}
      {activeTab === "stc" && <StcTable rows={visibleRows} missingCoverage={visibleMissingCoverage} clientType={appliedClientTypes[0] ?? "Residential"} openEditor={openRebateEditor} />}
      {activeTab === "activity" && <ActivityLogsWorkspace active={activityLogTab} onChange={setActivityLogTab} pricing={activity} contractors={contractorActivity} technicians={technicianActivity} />}
    </section>
    {editingRow && <div className={styles.backdrop}><section className={styles.editor} role="dialog" aria-modal="true" aria-labelledby="edit-title"><header><div><span>PROTECTED PRICING EDIT · STEP {editStep} OF 2</span><h2 id="edit-title">{editingRow.brand} · {editingRow.sizeLabel}</h2><p>{editingRow.productType} · {editingRow.configuration}</p></div><button type="button" aria-label="Close" onClick={() => setEditingId(null)}>×</button></header>{editStep === 1 ? <><div className={styles.editGrid}>{(Object.keys(fieldLabels) as EditableField[]).map((field) => <label key={field}><span>{fieldLabels[field]}</span><div><b>$</b><input type="number" min="0" step="0.01" value={editValues[field]} onChange={(event) => setEditValues((current) => ({ ...current, [field]: event.target.value }))} /></div></label>)}</div>{editError && <p className={styles.editError}>{editError}</p>}<p className={styles.editorNote}>Confirming writes an append-only Activity Log entry for every changed field. Direct Cost, Net Cost, GP Dollars and GP Percentages recalculate automatically.</p><footer><button type="button" onClick={() => setEditingId(null)}>Cancel</button><button type="button" onClick={reviewChanges}>Review Changes</button></footer></> : <><div className={styles.reviewList}>{(Object.keys(fieldLabels) as EditableField[]).filter((field) => Number(editingRow[field] ?? 0) !== Number(editValues[field])).map((field) => <article key={field}><span>{fieldLabels[field]}</span><strong>{money.format(Number(editingRow[field] ?? 0))}</strong><b>→</b><strong>{money.format(Number(editValues[field]))}</strong></article>)}</div><p className={styles.confirmWarning}>This change recalculates the affected GP row and cannot be removed from the Activity Log.</p><footer><button type="button" onClick={() => setEditStep(1)}>Back</button><button type="button" onClick={confirmChanges}>Confirm Pricing Update</button></footer></>}</section></div>}
    {commissionEditingRow && <div className={styles.backdrop}><section className={styles.editor} role="dialog" aria-modal="true" aria-labelledby="comms-edit-title"><header><div><span>PROTECTED COMMS EDIT · STEP {commissionStep} OF 2</span><h2 id="comms-edit-title">{commissionEditingRow.brand} · {commissionEditingRow.sizeLabel}</h2><p>Applied to Full, Rep and Minimum out-of-pocket GP prices</p></div><button type="button" aria-label="Close" onClick={() => setCommissionEditingId(null)}>×</button></header>{commissionStep === 1 ? <><label className={styles.singleRateField}><span>Comms Rate</span><div><b>%</b><input autoFocus type="number" min="0" max="100" step="0.01" value={commissionRateDraft} onChange={(event) => setCommissionRateDraft(event.target.value)} /></div></label>{commissionError && <p className={styles.editError}>{commissionError}</p>}<p className={styles.editorNote}>Each Comms amount equals its out-of-pocket GP Price × Comms Rate. No Direct Cost, STC or Net Cost appears in this view.</p><footer><button type="button" onClick={() => setCommissionEditingId(null)}>Cancel</button><button type="button" onClick={reviewCommission}>Review Change</button></footer></> : <><div className={styles.rateReview}><span>Current Rate</span><strong>{number.format(commissionEditingRow.commsRate)}%</strong><b>→</b><span>New Rate</span><strong>{number.format(Number(commissionRateDraft))}%</strong></div><p className={styles.confirmWarning}>Confirming recalculates Comms for all three out-of-pocket GP prices and records the rate change in the Activity Log.</p><footer><button type="button" onClick={() => setCommissionStep(1)}>Back</button><button type="button" onClick={confirmCommission}>Confirm Comms Update</button></footer></>}</section></div>}
    {rebateEditingRow && <div className={styles.backdrop}><section className={styles.editor} role="dialog" aria-modal="true" aria-labelledby="rebate-edit-title"><header><div><span>PROTECTED STC / PRC EDIT · STEP {rebateStep} OF 2</span><h2 id="rebate-edit-title">{rebateEditingRow.brand} · {rebateEditingRow.sizeLabel}</h2><p>{rebateEditingRow.productType} · retained certificate value</p></div><button type="button" aria-label="Close" onClick={() => setRebateEditingId(null)}>×</button></header>{rebateStep === 1 ? <><label className={styles.singleRateField}><span>STC / PRC Retained Value</span><div><b>$</b><input autoFocus type="number" min="0" step="0.01" value={rebateDraft} onChange={(event) => setRebateDraft(event.target.value)} /></div></label>{rebateError && <p className={styles.editError}>{rebateError}</p>}<p className={styles.editorNote}>This control stores the approved retained value only. It does not change or invent certificate calculations, rates, eligibility or compliance inputs.</p><footer><button type="button" onClick={() => setRebateEditingId(null)}>Cancel</button><button type="button" onClick={reviewRebate}>Review Change</button></footer></> : <><div className={styles.rateReview}><span>Current Value</span><strong>{formatValue(rebateEditingRow.rebateValue)}</strong><b>→</b><span>New Value</span><strong>{money.format(Number(rebateDraft))}</strong></div><p className={styles.confirmWarning}>Confirming recalculates the linked GP row and records the retained-value change in the Activity Log.</p><footer><button type="button" onClick={() => setRebateStep(1)}>Back</button><button type="button" onClick={confirmRebate}>Confirm STC / PRC Update</button></footer></>}</section></div>}
    {showAddProduct && <div className={styles.backdrop}><section className={styles.editor} role="dialog" aria-modal="true" aria-labelledby="add-product-title"><header><div><span>GP PRICE BUILD</span><h2 id="add-product-title">Add New Product</h2><p>The control is ready; final product fields and missing pricing will be completed in the last GP Build stage.</p></div><button type="button" aria-label="Close" onClick={() => setShowAddProduct(false)}>×</button></header><p className={styles.editorNote}>No cost, rebate, labour, Comms or selling price will be invented. A new product remains blocked until every controlled source and GP price is supplied.</p><footer><button type="button" onClick={() => setShowAddProduct(false)}>Close</button></footer></section></div>}
  </CalculatorShell>;
}

function ContractorRateRegister() {
  const [rates, setRates] = useState<ContractorRate[]>(initialContractorRates);
  const [entries, setEntries] = useState<ContractorActivity[]>([]);
  const [selectedContractor, setSelectedContractor] = useState("Matt");
  const [editingRate, setEditingRate] = useState<ContractorRate | null>(null);
  const [rateDraft, setRateDraft] = useState("");
  const [editStep, setEditStep] = useState<1 | 2>(1);
  const [editError, setEditError] = useState("");
  const [adding, setAdding] = useState(false);
  const [addingExpense, setAddingExpense] = useState(false);
  const [newContractor, setNewContractor] = useState({ contractor: "", rateBasis: "Per Job" });
  const [newExpense, setNewExpense] = useState({ contractor: "Matt", service: "", rateBasis: "Per Job", rate: "" });

  useEffect(() => {
    try {
      const storedRates = localStorage.getItem(CONTRACTOR_RATE_KEY);
      const storedActivity = localStorage.getItem(CONTRACTOR_ACTIVITY_KEY);
      if (storedRates) setRates(JSON.parse(storedRates));
      if (storedActivity) setEntries(JSON.parse(storedActivity));
    } catch { /* fail safely to controlled source */ }
  }, []);

  const contractors = useMemo(() => [...new Set(rates.map((row) => row.contractor))], [rates]);
  const visibleRates = useMemo(() => (selectedContractor === "Select All" ? rates : rates.filter((row) => row.contractor === selectedContractor)).slice().sort((a, b) => (b.rate ?? -1) - (a.rate ?? -1) || a.contractor.localeCompare(b.contractor) || a.service.localeCompare(b.service)), [rates, selectedContractor]);

  function openRateEditor(row: ContractorRate) {
    setEditingRate(row);
    setRateDraft(row.rate === null ? "" : String(row.rate));
    setEditStep(1);
    setEditError("");
  }

  function reviewRate() {
    const next = Number(rateDraft);
    if (rateDraft.trim() === "" || !Number.isFinite(next) || next < 0) {
      setEditError("Enter a valid contractor rate of zero or greater.");
      return;
    }
    setEditError("");
    setEditStep(2);
  }

  function confirmRate() {
    if (!editingRate) return;
    const occurredAt = new Date().toISOString();
    const nextValue = Number(rateDraft);
    const nextRates = rates.map((row) => row.id === editingRate.id ? { ...row, rate: nextValue, updatedOn: occurredAt, source: "Management protected update" } : row);
    const nextEntries: ContractorActivity[] = [{ id: `${occurredAt}-${editingRate.id}`, occurredAt, actor: "Vick · Management", contractor: editingRate.contractor, service: editingRate.service, action: "Rate updated", previousValue: editingRate.rate, newValue: nextValue }, ...entries];
    setRates(nextRates);
    setEntries(nextEntries);
    localStorage.setItem(CONTRACTOR_RATE_KEY, JSON.stringify(nextRates));
    localStorage.setItem(CONTRACTOR_ACTIVITY_KEY, JSON.stringify(nextEntries));
    setEditingRate(null);
  }

  function addContractor(event: FormEvent) {
    event.preventDefault();
    const contractor = newContractor.contractor.trim();
    if (!contractor) return;
    const contractorId = `PENDING-${contractor.toUpperCase().replace(/[^A-Z0-9]+/g, "-")}`;
    const trade = "Not recorded";
    const occurredAt = new Date().toISOString();
    const created = contractorRows(contractorId, contractor, contractor, trade, null, contractorServices.map(() => null)).map((row) => ({ ...row, rateBasis: newContractor.rateBasis, updatedOn: occurredAt, source: "Management-created contractor · rates pending" }));
    const nextRates = [...rates, ...created];
    const nextEntries: ContractorActivity[] = [{ id: `${occurredAt}-${contractorId}`, occurredAt, actor: "Vick · Management", contractor, service: "All services", action: "Contractor added", previousValue: null, newValue: null }, ...entries];
    setRates(nextRates);
    setEntries(nextEntries);
    setSelectedContractor(contractor);
    localStorage.setItem(CONTRACTOR_RATE_KEY, JSON.stringify(nextRates));
    localStorage.setItem(CONTRACTOR_ACTIVITY_KEY, JSON.stringify(nextEntries));
    setAdding(false);
    setNewContractor({ contractor: "", rateBasis: "Per Job" });
  }

  function openExpenseCreator() {
    const contractor = selectedContractor === "Select All" ? contractors[0] ?? "Matt" : selectedContractor;
    setNewExpense({ contractor, service: "", rateBasis: "Per Job", rate: "" });
    setAddingExpense(true);
  }

  function addExpense(event: FormEvent) {
    event.preventDefault();
    const rate = Number(newExpense.rate);
    const service = newExpense.service.trim();
    if (!newExpense.contractor || !service || newExpense.rate.trim() === "" || !Number.isFinite(rate) || rate < 0) return;
    const contractorRecord = rates.find((row) => row.contractor === newExpense.contractor);
    if (!contractorRecord) return;
    const occurredAt = new Date().toISOString();
    const created: ContractorRate = { ...contractorRecord, id: `${contractorRecord.contractorId}-${service.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${Date.now()}`, service, rateBasis: newExpense.rateBasis, rate, updatedOn: occurredAt, source: "Management-created expense" };
    const nextRates = [...rates, created];
    const nextEntries: ContractorActivity[] = [{ id: `${occurredAt}-${created.id}`, occurredAt, actor: "Vick · Management", contractor: created.contractor, service, action: "Expense added", previousValue: null, newValue: rate }, ...entries];
    setRates(nextRates);
    setEntries(nextEntries);
    setSelectedContractor(created.contractor);
    localStorage.setItem(CONTRACTOR_RATE_KEY, JSON.stringify(nextRates));
    localStorage.setItem(CONTRACTOR_ACTIVITY_KEY, JSON.stringify(nextEntries));
    setAddingExpense(false);
  }

  return <div className={styles.contractorWorkspace}>
    <div className={styles.contractorToolbar}>
      <div><span>CONTRACTOR</span><div className={styles.contractorChoices}>{[...contractors, "Select All"].map((contractor) => <button key={contractor} type="button" className={selectedContractor === contractor ? styles.contractorChoiceActive : ""} onClick={() => setSelectedContractor(contractor)}>{contractor}</button>)}</div></div>
      <div className={styles.contractorActions}><button type="button" className={styles.addExpenseButton} onClick={openExpenseCreator}>+ Add New Expense</button><button type="button" className={styles.addContractorButton} onClick={() => setAdding(true)}>+ Add New Contractor</button></div>
    </div>
    <div className={styles.contractorNotice}><strong>{selectedContractor === "Select All" ? "All contractor expenses" : `${selectedContractor} expenses`}</strong><span>Expenses are ordered from the highest rate to the lowest. Missing rates remain blocked until management enters an approved amount.</span></div>
    <div className={styles.tableWrap}><table className={styles.contractorTable}><thead><tr><th>Contractor</th><th>Expense</th><th>Rate Basis</th><th>Rate</th><th>Action</th><th>Last Updated</th></tr></thead><tbody>{visibleRates.map((row) => <tr key={row.id}><td><b>{row.contractor}</b></td><td><strong>{row.service}</strong></td><td>{row.rateBasis}</td><td className={row.rate === null ? styles.missingRate : styles.contractorRate}>{row.rate === null ? "Rate not supplied" : money.format(row.rate)}</td><td><button type="button" onClick={() => openRateEditor(row)}>Edit Rate</button></td><td>{row.updatedOn ? dateTime.format(new Date(row.updatedOn)) : "Date not recorded"}</td></tr>)}</tbody></table></div>
    {editingRate && <div className={styles.backdrop}><section className={styles.editor} role="dialog" aria-modal="true" aria-labelledby="contractor-rate-title"><header><div><span>PROTECTED RATE EDIT · STEP {editStep} OF 2</span><h2 id="contractor-rate-title">{editingRate.contractor} · {editingRate.service}</h2><p>{editingRate.rateBasis}</p></div><button type="button" aria-label="Close" onClick={() => setEditingRate(null)}>×</button></header>{editStep === 1 ? <><label className={styles.singleRateField}><span>New Rate</span><div><b>$</b><input autoFocus type="number" min="0" step="0.01" value={rateDraft} onChange={(event) => setRateDraft(event.target.value)} /></div></label>{editError && <p className={styles.editError}>{editError}</p>}<p className={styles.editorNote}>The approved rate remains unchanged until Step 2 is confirmed. Confirmation stamps the date and creates an append-only activity entry.</p><footer><button type="button" onClick={() => setEditingRate(null)}>Cancel</button><button type="button" onClick={reviewRate}>Review Change</button></footer></> : <><div className={styles.rateReview}><span>Current approved rate</span><strong>{editingRate.rate === null ? "Not supplied" : money.format(editingRate.rate)}</strong><b>→</b><span>New approved rate</span><strong>{money.format(Number(rateDraft))}</strong></div><p className={styles.confirmWarning}>Confirming updates the rate used by GP pricing and permanently records this change in the contractor activity log.</p><footer><button type="button" onClick={() => setEditStep(1)}>Back</button><button type="button" onClick={confirmRate}>Confirm Rate Update</button></footer></>}</section></div>}
    {adding && <div className={styles.backdrop}><form className={styles.editor} onSubmit={addContractor} role="dialog" aria-modal="true" aria-labelledby="add-contractor-title"><header><div><span>NEW CONTRACTOR</span><h2 id="add-contractor-title">Add Contractor</h2><p>New service rates remain blocked until management enters and confirms each rate.</p></div><button type="button" aria-label="Close" onClick={() => setAdding(false)}>×</button></header><div className={styles.contractorForm}><label><span>Contractor Name</span><input required value={newContractor.contractor} onChange={(event) => setNewContractor((current) => ({ ...current, contractor: event.target.value }))} /></label><label><span>Rate Basis</span><select value={newContractor.rateBasis} onChange={(event) => setNewContractor((current) => ({ ...current, rateBasis: event.target.value }))}><option>Per Job</option><option>Per Day</option><option>Per Hour</option></select></label></div><p className={styles.editorNote}>Adding a contractor creates the standard expense rows with no assumed prices. Enter approved rates using Edit Rate.</p><footer><button type="button" onClick={() => setAdding(false)}>Cancel</button><button type="submit">Add Contractor</button></footer></form></div>}
    {addingExpense && <div className={styles.backdrop}><form className={styles.editor} onSubmit={addExpense} role="dialog" aria-modal="true" aria-labelledby="add-expense-title"><header><div><span>NEW CONTRACTOR EXPENSE</span><h2 id="add-expense-title">Add New Expense</h2><p>Add one approved service expense to the selected contractor.</p></div><button type="button" aria-label="Close" onClick={() => setAddingExpense(false)}>×</button></header><div className={styles.contractorForm}><label><span>Contractor</span><select value={newExpense.contractor} onChange={(event) => setNewExpense((current) => ({ ...current, contractor: event.target.value }))}>{contractors.map((contractor) => <option key={contractor}>{contractor}</option>)}</select></label><label><span>Expense Name</span><input required value={newExpense.service} onChange={(event) => setNewExpense((current) => ({ ...current, service: event.target.value }))} /></label><label><span>Rate Basis</span><select value={newExpense.rateBasis} onChange={(event) => setNewExpense((current) => ({ ...current, rateBasis: event.target.value }))}><option>Per Job</option><option>Per Day</option><option>Per Hour</option><option>Per Metre</option><option>Per kWh</option><option>Flat</option></select></label><label><span>Approved Rate</span><input required type="number" min="0" step="0.01" value={newExpense.rate} onChange={(event) => setNewExpense((current) => ({ ...current, rate: event.target.value }))} /></label></div><p className={styles.editorNote}>The new expense is stamped with the current Sydney date and added permanently to the contractor activity log.</p><footer><button type="button" onClick={() => setAddingExpense(false)}>Cancel</button><button type="submit">Add Expense</button></footer></form></div>}
  </div>;
}

function technicianDailyCost(row: TechnicianRate) {
  if (row.employment === "Salary") return Number(row.annualSalary ?? 0) / 52 / 5;
  return Number(row.dayRateExGst ?? 0) * (row.gstApplies ? 1.1 : 1);
}

function technicianPeriodCost(row: TechnicianRate) {
  return technicianDailyCost(row) * row.days;
}

function TechnicianRateRegister() {
  const [rates, setRates] = useState<TechnicianRate[]>(initialTechnicianRates);
  const [entries, setEntries] = useState<TechnicianActivity[]>([]);
  const [teams, setTeams] = useState({ team1: ["Anil", "Stevan", "New Guy"], team2: ["Vinus", "John", "Kush"] });
  const [teamDraft, setTeamDraft] = useState({ team1: ["Anil", "Stevan", "New Guy"], team2: ["Vinus", "John", "Kush"] });
  const [editingTeams, setEditingTeams] = useState(false);
  const [teamEditStep, setTeamEditStep] = useState<1 | 2>(1);
  const [teamError, setTeamError] = useState("");
  const [editing, setEditing] = useState<TechnicianRate | null>(null);
  const [editStep, setEditStep] = useState<1 | 2>(1);
  const [editError, setEditError] = useState("");
  const [draft, setDraft] = useState({ baseRate: "", days: "", gstApplies: false });

  useEffect(() => {
    try {
      const storedRates = localStorage.getItem(TECHNICIAN_RATE_KEY);
      const storedActivity = localStorage.getItem(TECHNICIAN_ACTIVITY_KEY);
      const storedTeams = localStorage.getItem(TECHNICIAN_TEAM_KEY);
      if (storedRates) setRates(JSON.parse(storedRates));
      if (storedActivity) setEntries(JSON.parse(storedActivity));
      if (storedTeams) setTeams(JSON.parse(storedTeams));
    } catch { /* fail safely to the approved starting rates */ }
  }, []);

  const daySchedule = Array.from({ length: 10 }, (_, index) => index + 1);
  const anil = rates.find((row) => row.name === "Anil")!;
  const vinus = rates.find((row) => row.name === "Vinus")!;
  const team1Rows = rates.filter((row) => teams.team1.includes(row.name));
  const team2Rows = rates.filter((row) => teams.team2.includes(row.name));
  const team1DayCost = team1Rows.reduce((total, row) => total + technicianDailyCost(row), 0);
  const team2DayCost = team2Rows.reduce((total, row) => total + technicianDailyCost(row), 0);
  const teamUpdatedOn = [...team1Rows, ...team2Rows].map((row) => row.updatedOn).filter(Boolean).sort().at(-1) ?? null;

  function openTeamEditor() {
    setTeamDraft({ team1: [...teams.team1], team2: [...teams.team2] });
    setTeamEditStep(1);
    setTeamError("");
    setEditingTeams(true);
  }

  function toggleTeamMember(team: "team1" | "team2", name: string) {
    setTeamDraft((current) => ({ ...current, [team]: current[team].includes(name) ? current[team].filter((member) => member !== name) : [...current[team], name] }));
  }

  function reviewTeams() {
    if (!teamDraft.team1.length || !teamDraft.team2.length) {
      setTeamError("Team 1 and Team 2 must each have at least one technician.");
      return;
    }
    const duplicated = teamDraft.team1.filter((name) => teamDraft.team2.includes(name));
    if (duplicated.length) {
      setTeamError(`${duplicated.join(", ")} cannot be assigned to both teams at the same time.`);
      return;
    }
    setTeamError("");
    setTeamEditStep(2);
  }

  function confirmTeams() {
    const occurredAt = new Date().toISOString();
    const nextEntries: TechnicianActivity[] = [{ id: `${occurredAt}-team-presets`, occurredAt, actor: "Vick · Management", technician: "Team Presets", action: "Team membership updated", previousValue: `Team 1: ${teams.team1.join(", ")} · Team 2: ${teams.team2.join(", ")}`, newValue: `Team 1: ${teamDraft.team1.join(", ")} · Team 2: ${teamDraft.team2.join(", ")}` }, ...entries];
    setTeams(teamDraft);
    setEntries(nextEntries);
    localStorage.setItem(TECHNICIAN_TEAM_KEY, JSON.stringify(teamDraft));
    localStorage.setItem(TECHNICIAN_ACTIVITY_KEY, JSON.stringify(nextEntries));
    setEditingTeams(false);
  }

  function openTechnicianEditor(row: TechnicianRate) {
    setEditing(row);
    setEditStep(1);
    setEditError("");
    setDraft({ baseRate: String(row.employment === "Salary" ? row.annualSalary ?? "" : row.dayRateExGst ?? ""), days: String(row.days), gstApplies: row.gstApplies });
  }

  function reviewTechnician() {
    const baseRate = Number(draft.baseRate), days = Number(draft.days);
    if (!Number.isFinite(baseRate) || baseRate < 0 || !Number.isFinite(days) || days <= 0) {
      setEditError("Enter a valid rate and a number of days greater than zero.");
      return;
    }
    setEditError("");
    setEditStep(2);
  }

  function confirmTechnician() {
    if (!editing) return;
    const occurredAt = new Date().toISOString();
    const nextRow: TechnicianRate = { ...editing, annualSalary: editing.employment === "Salary" ? Number(draft.baseRate) : null, dayRateExGst: editing.employment === "Day Rate" ? Number(draft.baseRate) : null, days: Number(draft.days), gstApplies: editing.employment === "Day Rate" ? draft.gstApplies : false, updatedOn: occurredAt };
    const nextRates = rates.map((row) => row.id === editing.id ? nextRow : row);
    const previous = `${editing.employment === "Salary" ? moneyPrecise.format(editing.annualSalary ?? 0) + " annual" : moneyPrecise.format(editing.dayRateExGst ?? 0) + (editing.gstApplies ? " + GST/day" : "/day")} · ${editing.days} days`;
    const nextValue = `${nextRow.employment === "Salary" ? moneyPrecise.format(nextRow.annualSalary ?? 0) + " annual" : moneyPrecise.format(nextRow.dayRateExGst ?? 0) + (nextRow.gstApplies ? " + GST/day" : "/day")} · ${nextRow.days} days`;
    const nextEntries: TechnicianActivity[] = [{ id: `${occurredAt}-${editing.id}`, occurredAt, actor: "Vick · Management", technician: editing.name, action: "Labour rate updated", previousValue: previous, newValue: nextValue }, ...entries];
    setRates(nextRates);
    setEntries(nextEntries);
    localStorage.setItem(TECHNICIAN_RATE_KEY, JSON.stringify(nextRates));
    localStorage.setItem(TECHNICIAN_ACTIVITY_KEY, JSON.stringify(nextEntries));
    setEditing(null);
  }

  return <div className={styles.technicianWorkspace}>
    <section className={styles.teamPresetHeader}><div><span>EDITABLE TEAM PRESETS</span><h3>Labour teams for job-site costing</h3><p>Salary daily cost uses annual salary ÷ 52 weeks ÷ 5 working days. Day-rate GST is included only where approved.</p></div><button type="button" onClick={openTeamEditor}>Edit Team Presets</button></section>
    <div className={styles.teamCards}><section className={styles.teamCostCard}><div><span>TEAM 1</span><h3>{teams.team1.join(" + ")}</h3><p>Current one-day preset</p></div><div><span>ONE DAY COST</span><strong>{moneyPrecise.format(team1DayCost)}</strong><small>{teamUpdatedOn ? `Last updated ${dateTime.format(new Date(teamUpdatedOn))}` : "Starting rates recorded 21 Oct 2026"}</small></div></section><section className={styles.teamCostCard}><div><span>TEAM 2</span><h3>{teams.team2.join(" + ")}</h3><p>Current one-day preset</p></div><div><span>ONE DAY COST</span><strong>{moneyPrecise.format(team2DayCost)}</strong><small>{teamUpdatedOn ? `Last updated ${dateTime.format(new Date(teamUpdatedOn))}` : "Starting rates recorded 21 Oct 2026"}</small></div></section></div>
    <section className={styles.costSchedules}><article><header><span>SALARY DAILY COST SCHEDULE</span><h3>Anil and Vinus · 1 to 10 Days</h3></header><div className={styles.tableWrap}><table className={styles.scheduleTable}><thead><tr><th>Days</th><th>Anil · {moneyPrecise.format(technicianDailyCost(anil))}/day</th><th>Vinus · {moneyPrecise.format(technicianDailyCost(vinus))}/day</th></tr></thead><tbody>{daySchedule.map((days) => <tr key={days}><td><strong>{days}</strong></td><td>{moneyPrecise.format(technicianDailyCost(anil) * days)}</td><td>{moneyPrecise.format(technicianDailyCost(vinus) * days)}</td></tr>)}</tbody></table></div></article><article><header><span>TEAM JOB COST SCHEDULE</span><h3>Team 1 and Team 2 · 1 to 10 Days</h3></header><div className={styles.tableWrap}><table className={styles.scheduleTable}><thead><tr><th>Days</th><th>Team 1</th><th>Team 2</th></tr></thead><tbody>{daySchedule.map((days) => <tr key={days}><td><strong>{days}</strong></td><td>{moneyPrecise.format(team1DayCost * days)}</td><td>{moneyPrecise.format(team2DayCost * days)}</td></tr>)}</tbody></table></div></article></section>
    <div className={styles.tableWrap}><table className={styles.technicianTable}><thead><tr><th>Name</th><th>Cost Basis</th><th>No. of Days</th><th>Cost</th><th>Edit</th><th>Last Updated</th></tr></thead><tbody>{rates.map((row) => <tr key={row.id}><td><b>{row.name}</b>{teams.team1.includes(row.name) && <small>Team 1</small>}{teams.team2.includes(row.name) && <small>Team 2</small>}</td><td>{row.employment === "Salary" ? `${moneyPrecise.format(row.annualSalary ?? 0)} salary · ${moneyPrecise.format((row.annualSalary ?? 0) / 52)} weekly` : `${moneyPrecise.format(row.dayRateExGst ?? 0)}${row.gstApplies ? " + GST" : ""} per day`}</td><td><strong>{number.format(row.days)}</strong></td><td className={styles.technicianCost}>{moneyPrecise.format(technicianPeriodCost(row))}<small>{row.days === 1 ? "Selected day" : `${number.format(row.days)} working days`}</small></td><td><button type="button" onClick={() => openTechnicianEditor(row)}>Edit</button></td><td>{row.updatedOn ? dateTime.format(new Date(row.updatedOn)) : "21 Oct 2026"}</td></tr>)}</tbody></table></div>
    {editing && <div className={styles.backdrop}><section className={styles.editor} role="dialog" aria-modal="true" aria-labelledby="technician-edit-title"><header><div><span>PROTECTED LABOUR EDIT · STEP {editStep} OF 2</span><h2 id="technician-edit-title">{editing.name}</h2><p>{editing.employment}</p></div><button type="button" aria-label="Close" onClick={() => setEditing(null)}>×</button></header>{editStep === 1 ? <><div className={styles.contractorForm}><label><span>{editing.employment === "Salary" ? "Annual Salary" : "Day Rate Ex GST"}</span><input required type="number" min="0" step="0.01" value={draft.baseRate} onChange={(event) => setDraft((current) => ({ ...current, baseRate: event.target.value }))} /></label><label><span>No. of Days</span><input required type="number" min="0.5" step="0.5" value={draft.days} onChange={(event) => setDraft((current) => ({ ...current, days: event.target.value }))} /></label>{editing.employment === "Day Rate" && <label className={styles.gstToggle}><span>GST Treatment</span><span><input type="checkbox" checked={draft.gstApplies} onChange={(event) => setDraft((current) => ({ ...current, gstApplies: event.target.checked }))} /> Add 10% GST</span></label>}</div>{editError && <p className={styles.editError}>{editError}</p>}<p className={styles.editorNote}>Salary weekly cost is annual salary ÷ 52. Salary daily cost uses the approved five-day working week. Day rates add GST only when selected.</p><footer><button type="button" onClick={() => setEditing(null)}>Cancel</button><button type="button" onClick={reviewTechnician}>Review Change</button></footer></> : <><div className={styles.rateReview}><span>Current cost</span><strong>{moneyPrecise.format(technicianPeriodCost(editing))}</strong><b>→</b><span>New cost</span><strong>{moneyPrecise.format(technicianPeriodCost({ ...editing, annualSalary: editing.employment === "Salary" ? Number(draft.baseRate) : null, dayRateExGst: editing.employment === "Day Rate" ? Number(draft.baseRate) : null, days: Number(draft.days), gstApplies: editing.employment === "Day Rate" ? draft.gstApplies : false }))}</strong></div><p className={styles.confirmWarning}>Confirming recalculates the active team cost when this technician belongs to the team and records the change permanently.</p><footer><button type="button" onClick={() => setEditStep(1)}>Back</button><button type="button" onClick={confirmTechnician}>Confirm Labour Update</button></footer></>}</section></div>}
    {editingTeams && <div className={styles.backdrop}><section className={styles.editor} role="dialog" aria-modal="true" aria-labelledby="team-edit-title"><header><div><span>PROTECTED TEAM EDIT · STEP {teamEditStep} OF 2</span><h2 id="team-edit-title">Edit Team Presets</h2><p>Each technician can belong to one active team preset.</p></div><button type="button" aria-label="Close" onClick={() => setEditingTeams(false)}>×</button></header>{teamEditStep === 1 ? <><div className={styles.teamEditGrid}><fieldset><legend>Team 1</legend>{rates.map((row) => <label key={`team1-${row.id}`}><input type="checkbox" checked={teamDraft.team1.includes(row.name)} onChange={() => toggleTeamMember("team1", row.name)} /><span>{row.name}</span><strong>{moneyPrecise.format(technicianDailyCost(row))}/day</strong></label>)}</fieldset><fieldset><legend>Team 2</legend>{rates.map((row) => <label key={`team2-${row.id}`}><input type="checkbox" checked={teamDraft.team2.includes(row.name)} onChange={() => toggleTeamMember("team2", row.name)} /><span>{row.name}</span><strong>{moneyPrecise.format(technicianDailyCost(row))}/day</strong></label>)}</fieldset></div>{teamError && <p className={styles.editError}>{teamError}</p>}<footer><button type="button" onClick={() => setEditingTeams(false)}>Cancel</button><button type="button" onClick={reviewTeams}>Review Teams</button></footer></> : <><div className={styles.teamReview}><article><span>Team 1</span><strong>{teamDraft.team1.join(" + ")}</strong><b>{moneyPrecise.format(rates.filter((row) => teamDraft.team1.includes(row.name)).reduce((total, row) => total + technicianDailyCost(row), 0))}/day</b></article><article><span>Team 2</span><strong>{teamDraft.team2.join(" + ")}</strong><b>{moneyPrecise.format(rates.filter((row) => teamDraft.team2.includes(row.name)).reduce((total, row) => total + technicianDailyCost(row), 0))}/day</b></article></div><p className={styles.confirmWarning}>Confirming updates both 1–10 day team schedules and permanently records the membership change.</p><footer><button type="button" onClick={() => setTeamEditStep(1)}>Back</button><button type="button" onClick={confirmTeams}>Confirm Team Presets</button></footer></>}</section></div>}
  </div>;
}

function FilterGroup({ title, options, selected, onSelect, onSelectAll, single = false, showAll = true, emptyLabel = "No options available" }: { title: string; options: { key: string; label: string }[]; selected: string[]; onSelect: (value: string) => void; onSelectAll: () => void; single?: boolean; showAll?: boolean; emptyLabel?: string }) {
  const selectedOptions = options.filter((option) => selected.includes(option.key));
  const summary = selectedOptions.length === 1 ? selectedOptions[0].label : selectedOptions.length ? `${selectedOptions.length} selected` : "Select";
  return <details className={styles.filterGroup} data-selection={single ? "single" : "multiple"}><summary><span>{title}</span><strong>{summary}</strong></summary><div>{options.length ? <>{options.map((option) => <label key={option.key}><input type="checkbox" checked={selected.includes(option.key)} onChange={() => onSelect(option.key)} /><span>{option.label}</span></label>)}{showAll && <button type="button" className={styles.allFilterOption} onClick={onSelectAll}>All</button>}</> : <p className={styles.emptyFilter}>{emptyLabel}</p>}</div></details>;
}
function GpCells({ price, gp, percent }: { price: number | null; gp: number | null; percent: number | null }) { return <><td className={styles.priceCell}>{formatValue(price)}</td><td className={styles.gpValue}>{formatValue(gp)}</td><td className={styles.gpPercent}>{percent === null ? "Blocked" : `${number.format(percent)}%`}</td></>; }
function SyncedTableScroll({ children, compactRows = false }: { children: ReactNode; compactRows?: boolean }) {
  const topRef = useRef<HTMLDivElement>(null);
  const tableRef = useRef<HTMLDivElement>(null);
  const [contentWidth, setContentWidth] = useState(0);
  useEffect(() => {
    const table = tableRef.current;
    if (!table) return;
    const updateWidth = () => setContentWidth(table.scrollWidth);
    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(table);
    const inner = table.firstElementChild;
    if (inner) observer.observe(inner);
    return () => observer.disconnect();
  }, [children]);
  const sync = (source: HTMLDivElement, target: HTMLDivElement | null) => {
    if (target && Math.abs(target.scrollLeft - source.scrollLeft) > 1) target.scrollLeft = source.scrollLeft;
  };
  return <div className={`${styles.syncedTable} ${compactRows ? styles.twentyRowTable : ""}`}><div className={styles.topScroll} ref={topRef} onScroll={(event) => sync(event.currentTarget, tableRef.current)} aria-label="Horizontal table scroll"><div style={{ width: contentWidth }} /></div><div className={styles.tableWrap} ref={tableRef} onScroll={(event) => sync(event.currentTarget, topRef.current)}>{children}</div></div>;
}
function GpTable({ rows, openEditor, onAddProduct }: { rows: ReturnType<typeof calculateRow>[]; openEditor: (row: ReturnType<typeof calculateRow>) => void; onAddProduct: () => void }) { return <><div className={styles.tableActionBar}><div><strong>Linked GP Price Build</strong><span>Inventory, labour, Comms and rebates recalculate this controlled row.</span></div><button type="button" onClick={onAddProduct}>+ Add New Product</button></div><SyncedTableScroll><table className={styles.gpTable}><thead><tr><th>Product</th><th>Brand</th><th>Size</th><th>Configuration</th><th>Inventory</th><th>Electrician</th><th>Technician</th><th>Comms</th><th>Other Direct</th><th>Total Direct Cost</th><th>STC / PRC</th><th>Net Cost</th><th>Full GP Price</th><th>Full GP $</th><th>Full GP %</th><th>Rep GP Price</th><th>Rep GP $</th><th>Rep GP %</th><th>Minimum GP Price</th><th>Minimum GP $</th><th>Minimum GP %</th><th>Last Update</th><th>Action</th></tr></thead><tbody>{rows.map((row) => <tr key={row.id}><td><b>{row.productType}</b><small>{row.siteType}</small></td><td>{row.brand}</td><td><b>{row.sizeLabel}</b></td><td>{row.configuration}</td><td>{formatValue(row.inventoryCost)}</td><td>{formatValue(row.electricianCost)}</td><td>{formatValue(row.technicianCost)}</td><td>{formatValue(row.commsCost)}<small>{number.format(row.commsRate)}% of Full GP Price</small></td><td>{formatValue(row.otherDirectCost)}</td><td><strong>{formatValue(row.directCost)}</strong></td><td>{formatValue(row.rebateValue)}</td><td><strong>{formatValue(row.netCost)}</strong></td><GpCells price={row.fullPrice} gp={row.fullGp} percent={row.fullPercent} /><GpCells price={row.repPrice} gp={row.repGp} percent={row.repPercent} /><GpCells price={row.minimumPrice} gp={row.minimumGp} percent={row.minimumPercent} /><td>{dateOnly.format(new Date(row.updatedOn))}<small>{row.sourceSheet} row {row.sourceRow}</small></td><td><button type="button" onClick={() => openEditor(row)}>Edit</button></td></tr>)}</tbody></table>{!rows.length && <p className={styles.empty}>No pricing rows match the selected Product Type, Brand and Size filters.</p>}</SyncedTableScroll></>; }
function CommsTable({ rows, missingCoverage, openEditor }: { rows: ReturnType<typeof calculateRow>[]; missingCoverage: InventoryCommsCoverage[]; openEditor: (row: ReturnType<typeof calculateRow>) => void }) {
  return <>
    <div className={styles.commsRule}><strong>MANAGEMENT ONLY · Inventory-linked Comms coverage</strong><span>Every commissionable Inventory product must appear here. Comms = Out-of-Pocket GP Price × 4%. Missing approved GP tiers stay visible and blocked.</span></div>
    <SyncedTableScroll compactRows>
      <table className={styles.commsTable}>
        <thead><tr><th>Product</th><th>Brand</th><th>Size</th><th>Configuration</th><th>Full GP Price</th><th>Full Comms</th><th>Rep GP Price</th><th>Rep Comms</th><th>Minimum GP Price</th><th>Minimum Comms</th><th>Rate</th><th>Edit</th><th>Last Updated</th></tr></thead>
        <tbody>
          {rows.map((row) => <tr key={row.id}><td><b>{row.productType}</b><small>{row.siteType}</small></td><td>{row.brand}</td><td>{row.sizeLabel}</td><td>{row.configuration}</td><td className={styles.priceCell}>{formatValue(row.fullPrice)}</td><td className={styles.commsValue}>{formatValue(row.fullComms)}</td><td className={styles.priceCell}>{formatValue(row.repPrice)}</td><td className={styles.commsValue}>{formatValue(row.repComms)}</td><td className={styles.priceCell}>{formatValue(row.minimumPrice)}</td><td className={styles.commsValue}>{formatValue(row.minimumComms)}</td><td><strong>{number.format(row.commsRate)}%</strong></td><td><button type="button" onClick={() => openEditor(row)}>Edit Comms</button></td><td>{dateOnly.format(new Date(row.updatedOn))}</td></tr>)}
          {missingCoverage.map((item) => <tr key={`coverage-${item.inventoryProductId}`} className={styles.missingCoverageRow}><td><b>{item.productType}</b><small>Inventory linked</small></td><td><strong>{item.brand}</strong></td><td>{item.specification}</td><td>{item.product}<small>ID · {item.inventoryProductId}</small></td><td>Pricing required</td><td>Blocked</td><td>Pricing required</td><td>Blocked</td><td>Pricing required</td><td>Blocked</td><td>—</td><td><span className={styles.blockedBadge}>GP PRICES REQUIRED</span></td><td>{item.lastUpdated}</td></tr>)}
        </tbody>
      </table>
      {!rows.length && !missingCoverage.length && <p className={styles.empty}>No Inventory-linked Comms records match the selected filters.</p>}
    </SyncedTableScroll>
  </>;
}
function StcTable({ rows, missingCoverage, clientType, openEditor }: { rows: ReturnType<typeof calculateRow>[]; missingCoverage: InventoryCommsCoverage[]; clientType: ClientTypeFilter; openEditor: (row: ReturnType<typeof calculateRow>) => void }) {
  const prcEnabled = clientType === "Business PRCs";
  return <>
    <div className={styles.commsRule}><strong>MANAGEMENT ONLY · {prcEnabled ? "PRC enabled · Business PRCs" : `STC enabled · ${clientType}`}</strong><span>{prcEnabled ? "PRCs are available only for Business PRCs. Each deal still requires the approved BESS activity, date, network, inverter and solar inputs before a PRC can be generated." : `The controlled source value is shown as STC for ${clientType} clients.`}</span></div>
    <SyncedTableScroll compactRows>
      <table className={styles.stcTable}>
        <thead><tr><th>Product</th><th>Brand</th><th>Size</th><th>Configuration</th><th>STC Retained</th><th>PRC Retained</th><th>Edit</th><th>Last Updated</th></tr></thead>
        <tbody>
          {rows.map((row) => { const missingStc = row.rebateValue === null; const prcInputsRequired = prcEnabled; const blocked = prcInputsRequired || missingStc; return <tr key={row.id} className={blocked ? styles.missingCoverageRow : undefined}><td><b>{row.productType}</b><small>{row.siteType}</small></td><td>{row.brand}</td><td>{row.sizeLabel}</td><td>{row.configuration}</td><td className={!prcEnabled && !missingStc ? styles.commsValue : undefined}>{prcEnabled ? "Disabled" : formatValue(row.rebateValue)}</td><td>{prcEnabled ? "Required deal inputs pending" : "Disabled"}</td><td>{prcEnabled ? <a className={styles.calculateLink} href="/prc-calculator">Generate PRC</a> : missingStc ? <span className={styles.blockedBadge}>BLOCKED</span> : <button type="button" onClick={() => openEditor(row)}>Edit STC</button>}</td><td>{dateOnly.format(new Date(row.updatedOn))}</td></tr>; })}
          {!prcEnabled && missingCoverage.map((item) => <tr key={`stc-coverage-${item.inventoryProductId}`} className={styles.missingCoverageRow}><td><b>{item.productType}</b><small>Inventory linked</small></td><td><strong>{item.brand}</strong></td><td>{item.specification}</td><td>{item.product}<small>ID · {item.inventoryProductId}</small></td><td>Source link required</td><td>Disabled</td><td><span className={styles.blockedBadge}>BLOCKED</span></td><td>{item.lastUpdated}</td></tr>)}
        </tbody>
      </table>
      {!rows.length && !missingCoverage.length && <p className={styles.empty}>No source-linked STC / PRC records match the selected filters.</p>}
    </SyncedTableScroll>
  </>;
}
function activityArea(entry: ActivityEntry): ActivityLogTab {
  if (entry.field.startsWith("Comms Rate")) return "comms";
  if (entry.field === fieldLabels.rebateValue) return "stc";
  if (entry.field === fieldLabels.inventoryCost) return "inventory";
  return "gp";
}
function ActivityLogsWorkspace({ active, onChange, pricing, contractors, technicians }: { active: ActivityLogTab; onChange: (next: ActivityLogTab) => void; pricing: ActivityEntry[]; contractors: ContractorActivity[]; technicians: TechnicianActivity[] }) {
  const tabs: { id: ActivityLogTab; label: string }[] = [
    { id: "all", label: "Master Activity Log" },
    { id: "gp", label: "GP Price Build" },
    { id: "inventory", label: "Inventory" },
    { id: "contractors", label: "Contractors" },
    { id: "technicians", label: "Technicians" },
    { id: "comms", label: "Comms" },
    { id: "stc", label: "STC / PRC" },
  ];
  const filteredPricing = active === "all" ? pricing : pricing.filter((entry) => activityArea(entry) === active);
  const allEntries = [
    ...pricing.map((entry) => ({ id: entry.id, occurredAt: entry.occurredAt, actor: entry.actor, area: tabs.find((tab) => tab.id === activityArea(entry))?.label ?? "GP Price Build", record: entry.packageName, change: entry.field, previous: money.format(entry.previousValue), next: money.format(entry.newValue) })),
    ...contractors.map((entry) => ({ id: entry.id, occurredAt: entry.occurredAt, actor: entry.actor, area: "Contractors", record: `${entry.contractor} · ${entry.service}`, change: entry.action, previous: entry.previousValue === null ? "—" : money.format(entry.previousValue), next: entry.newValue === null ? "—" : money.format(entry.newValue) })),
    ...technicians.map((entry) => ({ id: entry.id, occurredAt: entry.occurredAt, actor: entry.actor, area: "Technicians", record: entry.technician, change: entry.action, previous: entry.previousValue, next: entry.newValue })),
  ].sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime());
  const count = active === "all" ? allEntries.length : active === "contractors" ? contractors.length : active === "technicians" ? technicians.length : filteredPricing.length;
  return <div className={styles.activityLogWorkspace}>
    <nav className={styles.activityLogTabs} aria-label="GP Protection activity log sections">{tabs.map((tab) => <button key={tab.id} type="button" className={active === tab.id ? styles.activityLogTabActive : ""} onClick={() => onChange(tab.id)}>{tab.label}</button>)}</nav>
    <div className={styles.activityLogSummary}><strong>{tabs.find((tab) => tab.id === active)?.label}</strong><span>{count} append-only {count === 1 ? "entry" : "entries"} · newest first</span></div>
    {active === "all" && <UnifiedActivityTable entries={allEntries} />}
    {active === "contractors" && <ContractorActivityTable entries={contractors} />}
    {active === "technicians" && <TechnicianActivityTable entries={technicians} />}
    {active !== "all" && active !== "contractors" && active !== "technicians" && <ActivityTable entries={filteredPricing} />}
  </div>;
}
function UnifiedActivityTable({ entries }: { entries: { id: string; occurredAt: string; actor: string; area: string; record: string; change: string; previous: string; next: string }[] }) {
  return <div className={styles.tableWrap}><table className={styles.unifiedActivityTable}><thead><tr><th>Date &amp; Time</th><th>Person</th><th>Area</th><th>Record</th><th>Change</th><th>Previous</th><th>New</th></tr></thead><tbody>{entries.map((entry) => <tr key={entry.id}><td>{dateTime.format(new Date(entry.occurredAt))}</td><td>{entry.actor}</td><td><strong>{entry.area}</strong></td><td>{entry.record}</td><td>{entry.change}</td><td>{entry.previous}</td><td><strong>{entry.next}</strong></td></tr>)}{!entries.length && <tr><td colSpan={7} className={styles.empty}>No confirmed changes have been recorded yet.</td></tr>}</tbody></table></div>;
}
function ContractorActivityTable({ entries }: { entries: ContractorActivity[] }) {
  return <div className={styles.tableWrap}><table className={styles.contractorActivityTable}><thead><tr><th>Date &amp; Time</th><th>Person</th><th>Contractor</th><th>Expense</th><th>Action</th><th>Previous</th><th>New</th></tr></thead><tbody>{entries.map((entry) => <tr key={entry.id}><td>{dateTime.format(new Date(entry.occurredAt))}</td><td>{entry.actor}</td><td>{entry.contractor}</td><td>{entry.service}</td><td>{entry.action}</td><td>{entry.previousValue === null ? "—" : money.format(entry.previousValue)}</td><td>{entry.newValue === null ? "—" : <strong>{money.format(entry.newValue)}</strong>}</td></tr>)}{!entries.length && <tr><td colSpan={7} className={styles.empty}>No contractor changes have been confirmed yet.</td></tr>}</tbody></table></div>;
}
function TechnicianActivityTable({ entries }: { entries: TechnicianActivity[] }) {
  return <div className={styles.tableWrap}><table className={styles.technicianActivityTable}><thead><tr><th>Date &amp; Time</th><th>Person</th><th>Technician</th><th>Action</th><th>Previous</th><th>New</th></tr></thead><tbody>{entries.map((entry) => <tr key={entry.id}><td>{dateTime.format(new Date(entry.occurredAt))}</td><td>{entry.actor}</td><td>{entry.technician}</td><td>{entry.action}</td><td>{entry.previousValue}</td><td><strong>{entry.newValue}</strong></td></tr>)}{!entries.length && <tr><td colSpan={6} className={styles.empty}>No technician changes have been confirmed yet.</td></tr>}</tbody></table></div>;
}
function SourceTable({ title, field, rows, openEditor }: { title: string; field: EditableField; rows: ReturnType<typeof calculateRow>[]; openEditor: (row: ReturnType<typeof calculateRow>) => void }) { return <div className={styles.tableWrap}><table className={styles.sourceTable}><thead><tr><th>Product</th><th>Brand</th><th>Size</th><th>Configuration</th><th>{title}</th><th>Total Direct Cost</th><th>Net Cost</th><th>Last Update</th><th>Action</th></tr></thead><tbody>{rows.map((row) => <tr key={row.id}><td><b>{row.productType}</b><small>{row.siteType}</small></td><td>{row.brand}</td><td>{row.sizeLabel}</td><td>{row.configuration}</td><td><strong>{formatValue(row[field])}</strong></td><td>{formatValue(row.directCost)}</td><td>{formatValue(row.netCost)}</td><td>{dateOnly.format(new Date(row.updatedOn))}<small>{row.sourceSheet} row {row.sourceRow}</small></td><td><button type="button" onClick={() => openEditor(row)}>Edit</button></td></tr>)}</tbody></table></div>; }
function ActivityTable({ entries }: { entries: ActivityEntry[] }) { return <div className={styles.tableWrap}><table className={styles.activityTable}><thead><tr><th>Date &amp; Time</th><th>Person</th><th>Source</th><th>Package</th><th>Field</th><th>Previous</th><th>New</th></tr></thead><tbody>{entries.map((entry) => <tr key={entry.id}><td>{dateTime.format(new Date(entry.occurredAt))}</td><td>{entry.actor}</td><td>{entry.source}</td><td>{entry.packageName}</td><td>{entry.field}</td><td>{money.format(entry.previousValue)}</td><td><strong>{money.format(entry.newValue)}</strong></td></tr>)}{!entries.length && <tr><td colSpan={7} className={styles.empty}>No manual pricing changes have been confirmed. Imported source rows remain traceable through their sheet and row references.</td></tr>}</tbody></table></div>; }
