import pvSource from "@/data/pricing/pv-prices.2026-10-15.json";
import gpSource from "@/data/pricing/gp-control-register.2026-10-20.json";
import { commissionablePanelInventory } from "@/data/inventory/commissionable-panels";
import { GpProtectionCalculator, type GpControlRow, type InventoryCommsCoverage } from "./gp-control-center";

const pvRows: GpControlRow[] = pvSource.packages.filter((item) => item.status === "approved").map((item) => ({
  id: item.id,
  sourceSheet: "PV Prices",
  sourceRow: item.sourceRow,
  productType: "PV",
  siteType: item.category === "Commercial PV" ? "Business" : "Residential",
  brands: [item.brand],
  brand: item.brand,
  sizeLabel: `${item.systemSizeKw} kW`,
  sizeValue: item.systemSizeKw,
  sizeUnit: "kW",
  configuration: `${item.panelCount} × ${item.panelWattage} W panels · ${item.inverterBrand} ${item.inverterSize}`,
  inventoryCost: (item.costs.stockCostCents + item.costs.otherMaterialCostCents) / 100,
  electricianCost: item.costs.electricianCostCents / 100,
  technicianCost: item.costs.technicianCostCents / 100,
  commsCost: item.costs.commissionCents / 100,
  otherDirectCost: item.costs.siteCostCents / 100,
  directCost: item.costs.directCostCents / 100,
  rebateValue: item.rebate.stcValueCents / 100,
  netCost: item.netCostCents / 100,
  fullPrice: item.pricing.fullGpPriceCents / 100,
  fullGp: item.pricing.fullGpValueCents / 100,
  fullPercent: item.pricing.fullGpPercent,
  repPrice: item.pricing.repGpPriceCents / 100,
  repGp: item.pricing.repGpValueCents / 100,
  repPercent: item.pricing.repGpPercent,
  minimumPrice: item.pricing.minimumGpPriceCents / 100,
  minimumGp: item.pricing.minimumGpValueCents / 100,
  minimumPercent: item.pricing.minimumGpPercent,
}));

const linkedRows = [...gpSource.batteries, ...gpSource.combos] as GpControlRow[];

const inventoryCommsCoverage: InventoryCommsCoverage[] = commissionablePanelInventory.map((item) => ({
  inventoryProductId: item.id,
  productType: "PV",
  brand: item.brand,
  product: item.product,
  specification: item.specification,
  lastUpdated: item.lastChanged,
}));

export default function GpProtectionPage() {
  return <GpProtectionCalculator rows={[...pvRows, ...linkedRows]} inventoryCommsCoverage={inventoryCommsCoverage} sourceVersion={gpSource.source.sourceVersion} sourceUpdatedOn={gpSource.source.importedOn} />;
}
