import "server-only";
import { catalogSeed } from "@/data/inventory/catalog";
import { matchesProducts, type PriceBasis, type PriceInput } from "./sale-price";
import { evaluatePrice } from "./discount-policy";
import { managerGrants } from "./manager-grants";
import { listedBattery, listedPanel, listedInverter, listedExtra } from "./inventory-matches";
import rawSnapshot from "@/data/pricing/pv-prices.2026-10-15.json";
import rawOptions from "@/data/pricing/pv-options.2026-10-15.json";
import rawApprovedBatteryCombo from "@/data/pricing/approved-battery-combo-pricing.2026-10-20.json";
import type { ControlledOptionsSnapshot, ControlledPanelOption, ControlledPricingSnapshot, ControlledPvPackage } from "./contracts";
import type { DealQuoteRequest, DealQuoteResponse, PricingPrerequisites, RepPricelistResponse, RepPricingOptionsResponse } from "./public-contracts";
import { hasApprovedPricelist, isExtraAllowed, isResidentialSite, validatePrerequisites } from "./prerequisite-rules";
import { validatePricingSnapshot } from "./validate-source";

const snapshot = validatePricingSnapshot(rawSnapshot as ControlledPricingSnapshot);
const options = validateOptionsSnapshot(rawOptions as ControlledOptionsSnapshot);
const approvedBatteryCombo = rawApprovedBatteryCombo as { source:{sourceVersion:string;importedOn:string}; batteries:Array<{brand:string;moduleKwh:number;moduleCount:number;batterySizeKwh:number;inverter:string;fullPrice:number;minimumPrice:number;sourceRow:number}>; combos:Array<{site:"Residential"|"Commercial";pvBrand:string;panelCount:number;systemSizeKw:number;pvInverter:string;batteryBrand:string;batterySizeKwh:number;batteryInverter:string;fullPrice:number;minimumPrice:number;sourceRow:number}> };

const availableBatteries = approvedBatteryCombo.batteries.filter(item =>
  listedBattery(item.brand, item.batterySizeKwh, item.inverter, item.moduleKwh, item.moduleCount));
const availablePv = snapshot.packages.filter(item =>
  listedPanel(item.brand, item.panelWattage) && listedInverter(item.inverterBrand, item.inverterSize));
const availableCombos = approvedBatteryCombo.combos.filter(item =>
  availableBatteries.some(b => b.brand === item.batteryBrand && b.inverter === item.batteryInverter &&
    Math.abs(b.batterySizeKwh - item.batterySizeKwh) < 1e-6) &&
  availablePv.some(p => p.category === item.site + " PV" && p.brand === item.pvBrand &&
    p.inverterSize === item.pvInverter && Math.abs(p.panelWattage * item.panelCount - item.systemSizeKw * 1000) < 1e-6));
const panels = options.panelOptions.filter(item => listedPanel(item.brand, item.wattage));
const inverters = options.inverterOptions.filter(item =>
  listedInverter(item.brand, item.sizeKw + (item.label.includes("three phase") ? "-3P" : "-1P")));
const extras = options.extras.filter(listedExtra);

const packagePrices: (PriceBasis & {floor:number})[] = [
  ...availablePv.map(p=>({id:p.id,system:"PV Only",site:p.category.split(" ")[0],panel:p.brand,watts:p.panelWattage,
    inverter:p.inverterSize,inverterBrand:p.inverterBrand,full:p.pricing.fullGpPriceCents,floor:p.pricing.minimumGpPriceCents,
    label:p.systemSizeKw+" kW / "+p.panelCount+" panels / "+p.inverterBrand+" "+p.inverterSize})),
  ...availableBatteries.map(p=>({id:"battery-"+p.sourceRow,system:"Battery Only",battery:p.brand,capacity:p.batterySizeKwh,
    batteryInverter:p.inverter,full:Math.round(p.fullPrice*100),floor:Math.round(p.minimumPrice*100),
    label:p.brand+" "+p.batterySizeKwh+" kWh / "+p.inverter})),
  ...availableCombos.map(p=>({id:"combo-"+p.site.toLowerCase()+"-"+p.sourceRow,system:"PV + Battery",site:p.site,
    panel:p.pvBrand,watts:Math.round(1000*p.systemSizeKw/p.panelCount),inverter:p.pvInverter,
    battery:p.batteryBrand,capacity:p.batterySizeKwh,batteryInverter:p.batteryInverter,
    full:Math.round(p.fullPrice*100),floor:Math.round(p.minimumPrice*100),
    label:p.systemSizeKw+" kW / "+p.batteryBrand+" "+p.batterySizeKwh+" kWh"}))
];
export function proposalPrices():PriceBasis[] {
  return packagePrices.map(({floor: _floor,...price})=>price);
}
export function salePriceTerms(input:PriceInput) {
  const source = packagePrices.find(p=>p.id===input.packageId);
  const products = input.productIds.map(id=>catalogSeed.find(item=>item.id===id));
  if (!source || !products.length || products.some(p=>!p) || !matchesProducts(source,products.filter(p=>p!==undefined)))
    throw new Error("Select an approved package matching the order.");
  return {full:source.full,floor:source.floor};
}
export function verifySalePrice(input:PriceInput) {
  const {full,floor}=salePriceTerms(input);
  return evaluatePrice(input,full,floor,managerGrants());
}

function validateOptionsSnapshot(value: ControlledOptionsSnapshot) {
  if (value.schemaVersion !== 1 || !value.source?.sourceVersion) throw new Error("Invalid pricing options source");
  const ids = [...value.panelOptions, ...value.inverterOptions, ...value.extras].map((item) => item.id);
  if (new Set(ids).size !== ids.length) throw new Error("Duplicate pricing option id");
  if (value.panelOptions.some((item) => item.wattage <= 0 || item.adjustments.length < 2 || item.adjustments.some((point) => point.sizeKw <= 0 || point.amountCents < 0))) throw new Error("Invalid panel option");
  if (value.inverterOptions.some((item) => item.sizeKw <= 0 || item.amountCents < 0)) throw new Error("Invalid inverter option");
  if (value.extras.some((item) => item.amountCents < 0 || item.defaultQuantity <= 0)) throw new Error("Invalid extra");
  return value;
}

function interpolate(points: Array<{ sizeKw: number; value: number }>, sizeKw: number) {
  const sorted = [...points].sort((a, b) => a.sizeKw - b.sizeKw);
  const exact = sorted.find((point) => Math.abs(point.sizeKw - sizeKw) < 0.0001);
  if (exact) return exact.value;
  const lower = [...sorted].reverse().find((point) => point.sizeKw < sizeKw);
  const upper = sorted.find((point) => point.sizeKw > sizeKw);
  if (!lower || !upper) throw new Error("Custom size is outside the approved pricing range");
  const ratio = (sizeKw - lower.sizeKw) / (upper.sizeKw - lower.sizeKw);
  return lower.value + (upper.value - lower.value) * ratio;
}

function roundedHundredCents(value: number) { return Math.round(value / 10000) * 10000; }
function phaseOf(item: ControlledPvPackage) { return item.inverterSize.toUpperCase().endsWith("1P") ? "1P" : "3P"; }
function inverterSizeKw(item: ControlledPvPackage) { return Number(item.inverterSize.split("-")[0]); }
function optionForPackageBrand(item: ControlledPvPackage) {
  const normalized = item.brand.toLowerCase().replace(" solar", "").trim();
  return panels.find((option) => option.brand.toLowerCase().replace(" solar", "").trim() === normalized);
}
function panelAdjustment(option: ControlledPanelOption, sizeKw: number) {
  return interpolate(option.adjustments.map((point) => ({ sizeKw: point.sizeKw, value: point.amountCents })), sizeKw);
}

export function getRepPricelist(prerequisites: PricingPrerequisites): RepPricelistResponse {
  validatePrerequisites(prerequisites);
  if (prerequisites.systemType === "Battery") {
    const wantedPhase = prerequisites.phaseType === "Three Phase" ? "3P" : prerequisites.phaseType === "Single Phase" ? "1P" : "";
    const packages = availableBatteries.filter(item => !wantedPhase || item.inverter.toUpperCase().includes(wantedPhase)).map(item => ({ id:`battery-${item.sourceRow}`,category:"Battery Only" as const,productFamily:"Battery" as const,brand:item.brand,systemSizeKw:item.batterySizeKwh,inverter:item.inverter,inverterBrand:item.brand,batteryBrand:item.brand,batterySizeKwh:item.batterySizeKwh,batteryCount:item.moduleCount,approvedPrice:item.fullPrice,availability:"Check stock" as const }));
    return {sourceVersion:approvedBatteryCombo.source.sourceVersion,asOf:approvedBatteryCombo.source.importedOn,packages};
  }
  if (prerequisites.systemType === "PV + Battery") {
    const category = prerequisites.siteType === "Residential" ? "Residential PV + Battery" : "Commercial PV + Battery";
    const packages = availableCombos.filter(item=>item.site===prerequisites.siteType).map(item=>({id:`combo-${item.site.toLowerCase()}-${item.sourceRow}`,category:category as "Residential PV + Battery"|"Commercial PV + Battery",productFamily:"PV + Battery" as const,brand:item.pvBrand,panelCount:item.panelCount,systemSizeKw:item.systemSizeKw,inverter:item.pvInverter,inverterBrand:item.pvInverter,batteryBrand:item.batteryBrand,batterySizeKwh:item.batterySizeKwh,approvedPrice:item.fullPrice,availability:"Check stock" as const}));
    return {sourceVersion:approvedBatteryCombo.source.sourceVersion,asOf:approvedBatteryCombo.source.importedOn,packages};
  }
  const category = isResidentialSite(prerequisites.siteType) ? "Residential PV" : "Commercial PV";
  const presetPackages = hasApprovedPricelist(prerequisites)
    ? availablePv.filter((item) => (item.brand === "Talesun" || item.brand === "Trina") && item.category === category)
    : [];
  return { sourceVersion: snapshot.source.sourceVersion, asOf: snapshot.source.importedOn, packages: presetPackages.map((item) => ({ id: item.id, category: item.category, productFamily:"PV" as const, brand: item.brand, panelWattage: item.panelWattage, panelCount: item.panelCount, systemSizeKw: item.systemSizeKw, inverter: item.inverterSize, inverterBrand: item.inverterBrand, approvedPrice: item.pricing.fullGpPriceCents / 100, availability: "Check stock" as const })) };
}

export function getRepPricingOptions(prerequisites: PricingPrerequisites): RepPricingOptionsResponse {
  validatePrerequisites(prerequisites);
  return {
    sourceVersion: options.source.sourceVersion,
    asOf: options.source.importedOn,
    panelOptions: panels.map(({ id, brand, wattage }) => ({ id, brand, wattage })),
    inverterOptions: inverters.map(({ id, sizeKw, brand, label, amountCents }) => ({ id, sizeKw, brand, label, priceAdjustment: amountCents / 100 })),
    extras: extras.map(({ amountCents, ...item }) => ({ ...item, price: amountCents / 100 })).filter((item) => isExtraAllowed(item, prerequisites))
  };
}

export function calculateDealQuote(request: DealQuoteRequest, capture?: (input:PriceInput,terms:{full:number;floor:number})=>void): DealQuoteResponse {
  const prerequisites = validatePrerequisites(request.prerequisites);
  if (!hasApprovedPricelist(prerequisites)) throw new Error("This pricing source is not approved yet");
  if (prerequisites.systemType !== "PV") throw new Error("Use the approved package price for this product family. Custom configuration is not enabled yet");
  const base = availablePv.find((item) => item.id === request.basePackageId);
  if (!base) throw new Error("Approved package not found");
  const requiredCategory = isResidentialSite(prerequisites.siteType) ? "Residential PV" : "Commercial PV";
  if (base.category !== requiredCategory) throw new Error("This package does not match the selected Client Type");

  const selectedPanel = request.panelOptionId ? panels.find((item) => item.id === request.panelOptionId) : undefined;
  if (request.panelOptionId && !selectedPanel) throw new Error("Approved panel option not found");
  if (selectedPanel && base.category !== "Residential PV") throw new Error("Panel upgrades are not approved for this commercial package");

  const requestedSize = request.desiredSystemSizeKw;
  if (requestedSize !== undefined && (!Number.isFinite(requestedSize) || requestedSize <= 0)) throw new Error("Enter a valid system size");

  const finalPanelWattage = selectedPanel?.wattage ?? base.panelWattage;
  const panelCount = requestedSize !== undefined ? Math.ceil((requestedSize * 1000) / finalPanelWattage) : selectedPanel ? Math.ceil((base.systemSizeKw * 1000) / finalPanelWattage) : base.panelCount;
  const actualSize = Number(((panelCount * finalPanelWattage) / 1000).toFixed(3));

  const peers = snapshot.packages.filter((item) => item.brand === base.brand && phaseOf(item) === phaseOf(base));
  const packagePrice = requestedSize === undefined
    ? base.pricing.fullGpPriceCents
    : roundedHundredCents(interpolate(peers.map((item) => ({ sizeKw: item.systemSizeKw, value: item.pricing.fullGpPriceCents })), actualSize));
  const protectedBase = requestedSize === undefined
    ? base.pricing.minimumGpPriceCents
    : roundedHundredCents(interpolate(peers.map((item) => ({ sizeKw: item.systemSizeKw, value: item.pricing.minimumGpPriceCents })), actualSize));

  let panelAdjustmentCents = 0;
  if (selectedPanel) {
    const currentPanel = optionForPackageBrand(base);
    if (!currentPanel) throw new Error("No approved panel upgrade baseline exists for this package");
    panelAdjustmentCents = roundedHundredCents(panelAdjustment(selectedPanel, actualSize) - panelAdjustment(currentPanel, actualSize));
  }

  const selectedInverter = request.inverterOptionId ? inverters.find((item) => item.id === request.inverterOptionId) : undefined;
  if (request.inverterOptionId && !selectedInverter) throw new Error("Approved inverter option not found");
  if (selectedInverter && selectedInverter.sizeKw !== inverterSizeKw(base)) throw new Error("This inverter upgrade is not approved for the selected package");
  const inverterAdjustmentCents = selectedInverter?.amountCents ?? 0;

  const selectedExtras = (request.extras ?? []).map((selection) => {
    const extra = extras.find((item) => item.id === selection.id);
    if (!extra) throw new Error("Approved extra not found");
    if (!isExtraAllowed({ id: extra.id, category: extra.category }, prerequisites)) throw new Error("This extra is not permitted for the selected site requirements");
    if (!Number.isInteger(selection.quantity) || selection.quantity < 1 || selection.quantity > 500) throw new Error("Invalid extra quantity");
    return { id: extra.id, name: extra.name, quantity: selection.quantity, lineTotalCents: extra.amountCents * selection.quantity };
  });
  const extrasTotalCents = selectedExtras.reduce((sum, item) => sum + item.lineTotalCents, 0);
  const totalCents = packagePrice + panelAdjustmentCents + inverterAdjustmentCents + extrasTotalCents;
  const protectedFloorCents = protectedBase + panelAdjustmentCents + inverterAdjustmentCents + extrasTotalCents;
  if (totalCents <= 0 || protectedFloorCents <= 0) throw new Error("This configuration does not have a valid approved price");

  let priceProtection: DealQuoteResponse["priceProtection"];
  if (request.requestedPrice !== undefined) {
    if (!Number.isFinite(request.requestedPrice) || request.requestedPrice <= 0) throw new Error("Enter a valid requested price");
    const validReasons = ["Price Match", "Referral Chain", "Friends", "Repeat Client", "Other"];
    if (!request.lowerPriceReason || !validReasons.includes(request.lowerPriceReason)) throw new Error("Select a reason for the lower price request");
    if (request.lowerPriceReason === "Other" && !request.lowerPriceOtherReason?.trim()) throw new Error("Enter the reason for this lower price request");
    const requestedCents = Math.round(request.requestedPrice * 100);
    const input = {dealId:prerequisites.dealId,packageId:base.id,total:requestedCents,charged:extrasTotalCents,included:0,
      productIds:[selectedPanel?.id ?? base.brand,selectedInverter?.id ?? base.inverterSize,String(panelCount),...selectedExtras.map(e=>e.id+"x"+e.quantity).sort()]};
    const terms = {full:totalCents-extrasTotalCents,floor:protectedFloorCents-extrasTotalCents};
    capture?.(input,terms);
    const assessment = evaluatePrice(input,terms.full,terms.floor,managerGrants());
    const approved = assessment.allowed;
    priceProtection = approved
      ? { status: "approved", requestedPrice: request.requestedPrice, approvedPrice: request.requestedPrice, message: assessment.message }
      : { status: "blocked", requestedPrice: request.requestedPrice, message: "This price is outside the approved pricing rules. Contact management." };
  }

  return {
    quoteId: crypto.randomUUID(),
    sourceVersions: [snapshot.source.sourceVersion, options.source.sourceVersion],
    packageId: base.id,
    category: base.category,
    systemSizeKw: actualSize,
    requestedSystemSizeKw: requestedSize,
    panelBrand: selectedPanel?.brand ?? base.brand,
    panelWattage: finalPanelWattage,
    panelCount,
    inverterBrand: selectedInverter?.brand ?? base.inverterBrand,
    inverter: selectedInverter?.label ?? base.inverterSize,
    packagePrice: packagePrice / 100,
    panelAdjustment: panelAdjustmentCents / 100,
    inverterAdjustment: inverterAdjustmentCents / 100,
    extrasTotal: extrasTotalCents / 100,
    totalPrice: totalCents / 100,
    selectedExtras: selectedExtras.map(({ lineTotalCents, ...item }) => ({ ...item, lineTotal: lineTotalCents / 100 })),
    priceProtection
  };
}

export function getManagementPricingSnapshot() { return snapshot; }
