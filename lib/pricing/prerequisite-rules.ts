import type { BatteryBrand, PricingPrerequisites, RepExtra, RoofType, SiteType, SystemType } from "./public-contracts";

export const siteTypes: SiteType[] = ["Residential", "Commercial"];
export const systemTypes: SystemType[] = ["PV", "Battery", "PV + Battery", "C&I", "EV"];
export const roofTypes: RoofType[] = ["Tile", "Tile - Terracotta", "Tile - Spanish", "Metal", "Metal - Klip Lock", "Metal Flat", "Metal - Tilt", "Metal Unsure", "Concrete"];
export const batteryBrands: BatteryBrand[] = ["Pylontech", "FOXESS", "GoodWe", "Sigen"];
export const dwellingTypes = ["Torrens Title", "Townhouse", "Duplex - Strata", "Villa Strata"] as const;
export const businessTypes = ["Warehouse", "Petrol Station", "Supermarket", "Office Suite", "Other"] as const;
export const phaseTypes = ["Single Phase", "Two Phase", "Three Phase", "Unsure"] as const;
export const heightTypes = ["Single", "Double", "Triple", "Scissor Lift"] as const;

export function isResidentialSite(siteType: SiteType) { return siteType === "Residential"; }
export function includesPv(systemType: SystemType) { return systemType === "PV" || systemType === "PV + Battery"; }
export function includesBattery(systemType: SystemType) { return systemType === "Battery" || systemType === "PV + Battery" || systemType === "C&I"; }
export function includesEv(systemType: SystemType) { return systemType === "EV"; }
export function hasApprovedPricelist(prerequisites: PricingPrerequisites) { return ["PV", "Battery", "PV + Battery"].includes(prerequisites.systemType); }

export function validatePrerequisites(value: PricingPrerequisites) {
  if (!value?.dealId?.trim()) throw new Error("Select the Client Name from the Deals board");
  if (!siteTypes.includes(value.siteType)) throw new Error("Select a valid Client Type");
  if (!systemTypes.includes(value.systemType)) throw new Error("Select a valid System Type");
  if (!value.dwellingType?.trim()) throw new Error("Select the Building Type before pricing");
  if (isResidentialSite(value.siteType) && !dwellingTypes.includes(value.dwellingType as (typeof dwellingTypes)[number])) throw new Error("Select a valid residential Building Type");
  if (!isResidentialSite(value.siteType) && !businessTypes.includes(value.dwellingType as (typeof businessTypes)[number])) throw new Error("Select a valid commercial Building Type");
  if (!phaseTypes.includes(value.phaseType as (typeof phaseTypes)[number])) throw new Error("Select a valid Phase Type");
  if (!value.roofType || !roofTypes.includes(value.roofType)) throw new Error("Select the Roof Type before pricing");
  if (!heightTypes.includes(value.height as (typeof heightTypes)[number])) throw new Error("Select a valid Height");
  if (value.checksDone !== true) throw new Error("Confirm Checks Done before pricing");
  if (value.systemType === "C&I" && isResidentialSite(value.siteType)) throw new Error("C&I requires a Commercial site");
  if (value.batteryBrand && !batteryBrands.includes(value.batteryBrand)) throw new Error("Select a valid Battery Brand");
  return value;
}

export function isExtraAllowed(extra: Pick<RepExtra, "id" | "category">, prerequisites: PricingPrerequisites) {
  if (extra.category === "EV charger" && !includesEv(prerequisites.systemType)) return false;
  if (["Battery", "Battery backup", "Gateway"].includes(extra.category) && !includesBattery(prerequisites.systemType)) return false;
  if (extra.category === "Gateway" && prerequisites.batteryBrand !== "Sigen") return false;
  if (extra.id === "tilt-kit" && prerequisites.roofType.startsWith("Tile")) return false;
  return true;
}
