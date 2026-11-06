export type PriceCategory = "Residential PV" | "Commercial PV" | "Battery Only" | "Residential PV + Battery" | "Commercial PV + Battery";
export type Availability = "Check stock";

export type SiteType = "Residential" | "Commercial";
export type SystemType = "PV" | "Battery" | "PV + Battery" | "C&I" | "EV";
export type RoofType = "Tile" | "Tile - Terracotta" | "Tile - Spanish" | "Metal" | "Metal - Klip Lock" | "Metal Flat" | "Metal - Tilt" | "Metal Unsure" | "Concrete";
export type BatteryBrand = "Pylontech" | "FOXESS" | "GoodWe" | "Sigen";
export type PricingPrerequisites = { dealId: string; siteType: SiteType; systemType: SystemType; dwellingType: string; phaseType: string; roofType: RoofType; height: string; checksDone: boolean; batteryBrand?: BatteryBrand };
export type LowerPriceReason = "Price Match" | "Referral Chain" | "Friends" | "Repeat Client" | "Other";

export type PricePackage = { id: string; category: PriceCategory; productFamily: "PV" | "Battery" | "PV + Battery"; brand: string; panelWattage?: number; panelCount?: number; systemSizeKw: number; inverter: string; inverterBrand: string; batteryBrand?: string; batterySizeKwh?: number; batteryCount?: number; approvedPrice: number; availability: Availability };
export type RepPricelistResponse = { sourceVersion: string; asOf: string; packages: PricePackage[] };

export type RepPanelOption = { id: string; brand: string; wattage: number };
export type RepInverterOption = { id: string; sizeKw: number; brand: string; label: string; priceAdjustment: number };
export type RepExtra = { id: string; category: string; name: string; serviceType: string; description: string; unit: "job" | "unit" | "panel" | "metre"; defaultQuantity: number; price: number };
export type RepPricingOptionsResponse = { sourceVersion: string; asOf: string; panelOptions: RepPanelOption[]; inverterOptions: RepInverterOption[]; extras: RepExtra[] };

export type DealExtraSelection = { id: string; quantity: number };
export type DealQuoteRequest = { prerequisites: PricingPrerequisites; basePackageId: string; desiredSystemSizeKw?: number; panelOptionId?: string; inverterOptionId?: string; extras?: DealExtraSelection[]; requestedPrice?: number; lowerPriceReason?: LowerPriceReason; lowerPriceOtherReason?: string };
export type DealQuoteResponse = {
  quoteId: string;
  sourceVersions: string[];
  packageId: string;
  category: PriceCategory;
  systemSizeKw: number;
  requestedSystemSizeKw?: number;
  panelBrand: string;
  panelWattage: number;
  panelCount: number;
  inverterBrand: string;
  inverter: string;
  packagePrice: number;
  panelAdjustment: number;
  inverterAdjustment: number;
  extrasTotal: number;
  totalPrice: number;
  selectedExtras: Array<{ id: string; name: string; quantity: number; lineTotal: number }>;
  priceProtection?: { status: "approved" | "blocked"; requestedPrice: number; approvedPrice?: number; message: string };
};

export const currency = new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD", maximumFractionDigits: 0 });
