export type PriceCategory = "Residential PV" | "Commercial PV";

export type PricingSource = {
  sourceId: string;
  spreadsheetId: string;
  spreadsheetName: string;
  sheetId: number;
  sheetName: string;
  importedOn: string;
  sourceVersion: string;
  status: "management-reviewed-working-source";
};

export type ControlledPvPackage = {
  id: string;
  status: "approved";
  category: PriceCategory;
  productFamily: "PV Only";
  brand: string;
  panelWattage: number;
  panelCount: number;
  systemSizeKw: number;
  inverterSize: string;
  inverterBrand: string;
  pricing: { currency: "AUD"; gstTreatment: "source-supplied-no-auto-gst"; fullGpPriceCents: number; repGpPriceCents: number; minimumGpPriceCents: number; fullGpPercent: number; repGpPercent: number; minimumGpPercent: number; fullGpValueCents: number; repGpValueCents: number; minimumGpValueCents: number };
  costs: { panelCostCents: number; inverterCostCents: number; rackingCostCents: number; otherMaterialCostCents: number; stockCostCents: number; electricianCostCents: number; technicianDays: number; technicianCostCents: number; commissionCents: number; siteCostCents: number; directCostCents: number };
  rebate: { stcPoints: number; stcValueCents: number };
  netCostCents: number;
  sourceRow: number;
};

export type ControlledPricingSnapshot = { schemaVersion: 1; source: PricingSource; packages: ControlledPvPackage[] };

export type PriceAdjustmentPoint = { sizeKw: number; amountCents: number };
export type ControlledPanelOption = { id: string; brand: string; wattage: number; adjustments: PriceAdjustmentPoint[] };
export type ControlledInverterOption = { id: string; sizeKw: number; brand: string; label: string; amountCents: number };
export type ControlledExtra = { id: string; category: string; name: string; serviceType: string; description: string; unit: "job" | "unit" | "panel" | "metre"; defaultQuantity: number; amountCents: number };
export type ControlledOptionsSnapshot = {
  schemaVersion: 1;
  source: { spreadsheetId: string; spreadsheetName: string; sourceVersion: string; importedOn: string; panelRange: string; inverterRange: string; extrasRange: string };
  panelOptions: ControlledPanelOption[];
  inverterOptions: ControlledInverterOption[];
  extras: ControlledExtra[];
};
