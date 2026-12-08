import "server-only";

import batterySource from "@/data/pricing/gp-battery-review.2026-10-22.json";
import pvSource from "@/data/pricing/gp-pv-review.2026-10-22.json";
import gpControlSource from "@/data/pricing/gp-control-register.2026-10-20.json";
import approvedComboSource from "@/data/pricing/approved-battery-combo-pricing.2026-10-20.json";
import cabinetSource from "@/data/pricing/cabinet-storage-battery-only.2026-10-24.json";
import { commissionablePanelInventory } from "@/data/inventory/commissionable-panels";
import { GpProtectionCalculator, type GpControlRow, type InventoryCommsCoverage } from "./gp-control-center";

const batteryRows = batterySource.batteries as GpControlRow[];
const pvRows = pvSource.pv as GpControlRow[];

function currency(value: number) {
  return new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
}

type CabinetSourceValue = string | number | null;
type CabinetSourceRow = { sourceRow: number; values: CabinetSourceValue[]; formattedValues: string[] };
type CabinetConfiguration = {
  sourceRow: number; brand: "KSTAR" | "GoodWe"; nominalUsage: number; batteryCount: number; size: number; unitLiftWeight: number | null;
  usableCapacity: number; inverter: string; totalCost: number; fullPrice: number; repPrice: number; minimumPrice: number;
  fullPercent: number; repPercent: number; minimumPercent: number; gpFullValue: number; gpRepValue: number; gpMinimumValue: number; commissionCost: number;
  batteryCost: number; inverterCost: number; materialCost: number; otherDirectCost: number; electricianCost: number; directCost: number;
  federalBatteryStcs: number | null; prcs: number; stcValueRetained: number | null; prcValue: number; totalRebateRetained: number;
  formattedValues: string[]; approvalStatus: "Pending Management Approval";
};

const sourceNumber = (value: CabinetSourceValue) => typeof value === "number" ? value : Number(value);
const sourceNullableNumber = (value: CabinetSourceValue) => typeof value === "number" ? value : null;
const cabinetConfigurations: CabinetConfiguration[] = (cabinetSource.rows as CabinetSourceRow[]).map(({ sourceRow, values, formattedValues }) => ({
  sourceRow,
  brand: values[0] as CabinetConfiguration["brand"],
  nominalUsage: sourceNumber(values[1]),
  batteryCount: sourceNumber(values[2]),
  size: sourceNumber(values[3]),
  unitLiftWeight: sourceNullableNumber(values[4]),
  usableCapacity: sourceNumber(values[5]),
  inverter: String(values[6]),
  totalCost: sourceNumber(values[7]),
  fullPrice: sourceNumber(values[8]),
  repPrice: sourceNumber(values[9]),
  minimumPrice: sourceNumber(values[10]),
  fullPercent: sourceNumber(values[11]) * 100,
  repPercent: sourceNumber(values[12]) * 100,
  minimumPercent: sourceNumber(values[13]) * 100,
  gpFullValue: sourceNumber(values[14]),
  gpRepValue: sourceNumber(values[15]),
  gpMinimumValue: sourceNumber(values[16]),
  commissionCost: sourceNumber(values[17]),
  batteryCost: sourceNumber(values[18]),
  inverterCost: sourceNumber(values[19]),
  materialCost: sourceNumber(values[20]),
  otherDirectCost: sourceNumber(values[21]),
  electricianCost: sourceNumber(values[22]),
  directCost: sourceNumber(values[23]),
  federalBatteryStcs: sourceNullableNumber(values[24]),
  prcs: sourceNumber(values[25]),
  stcValueRetained: sourceNullableNumber(values[26]),
  prcValue: sourceNumber(values[27]),
  totalRebateRetained: sourceNumber(values[28]),
  formattedValues,
  approvalStatus: "Pending Management Approval",
}));

const cabinetRows: GpControlRow[] = cabinetConfigurations.map((item) => ({
  id: `cabinet-${item.brand}-${item.sourceRow}-${item.size}-${item.inverter}`.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
  sourceSheet: "Cabinet Storage Battery Only",
  sourceRow: item.sourceRow,
  productType: "Cabinet Storage",
  siteType: "Business",
  brands: [item.brand],
  brand: item.brand,
  sizeLabel: `${item.size} kWh · ${item.inverter}`,
  sizeValue: item.size,
  sizeUnit: "kWh",
  configuration: `${item.brand} cabinet · ${item.batteryCount} stack${item.batteryCount > 1 ? "s" : ""} · ${item.inverter} inverter`,
  inventoryCost: item.batteryCost + item.inverterCost + item.materialCost,
  electricianCost: null,
  technicianCost: null,
  commsCost: item.commissionCost,
  otherDirectCost: item.otherDirectCost,
  directCost: item.directCost,
  rebateValue: item.totalRebateRetained,
  netCost: item.totalCost,
  fullPrice: item.fullPrice,
  fullGp: item.gpFullValue,
  fullPercent: item.fullPercent,
  repPrice: item.repPrice,
  repGp: item.gpRepValue,
  repPercent: item.repPercent,
  minimumPrice: item.minimumPrice,
  minimumGp: item.gpMinimumValue,
  minimumPercent: item.minimumPercent,
  approvalStatus: item.approvalStatus,
  exactSource: {
    section: item.brand.toLowerCase(),
    sectionLabel: `${item.brand} · Cabinet Battery Only · Cleaned Eligible Register`,
    headers: cabinetSource.source.columnHeaders as string[],
    values: item.formattedValues,
  },
}));

type ApprovedCombo = (typeof approvedComboSource.combos)[number];
type ControlCombo = (typeof gpControlSource.combos)[number];

const comboHeaders = [
  "Client Type", "Source Row", "PV", "No of Panels", "System Size", "PV Inverter Size", "Battery", "Battery Size", "Battery Inverter Size",
  "Total Cost", "Extra Cost (PV Inverter Allowance)", "Full GP Price", "Rep GP Price", "Minimum GP Price", "GP Full %", "GP Rep %", "GP Minimum %",
  "GP Full Value", "GP Rep Value", "GP Minimum Value", "PV Direct Cost Excl. Inverter", "Battery Direct Cost", "Combined Direct Cost", "PV STC/Rebate",
  "Battery STC/Rebate", "Combined STC/Rebate", "PV Net Cost", "Battery Net Cost",
];

const percent = (value: number) => `${value.toFixed(1)}%`;
const closeEnough = (left: number | null, right: number) => left !== null && Math.abs(left - right) < 0.011;
const sourceMoney = (value: string | undefined) => Number((value ?? "0").replace(/[^0-9.-]/g, ""));

function comboRow(control: ControlCombo, approved: ApprovedCombo): GpControlRow {
  const pv = pvRows.find((row) => row.brand === approved.pvBrand && closeEnough(row.sizeValue, approved.systemSizeKw) && row.configuration.startsWith(`${approved.pvInverter} ·`));
  const battery = batteryRows.find((row) => row.brand === approved.batteryBrand && closeEnough(row.sizeValue, approved.batterySizeKwh) && row.sourceColumns?.inverterSize === approved.batteryInverter);
  if (!pv?.exactSource || !battery?.sourceColumns) throw new Error(`Missing controlled source link for ${control.sourceSheet} row ${control.sourceRow}`);

  const pvInverterAllowance = sourceMoney(pv.exactSource.values[17]);
  const pvDirectExcludingInverter = Number((Number(pv.directCost) - pvInverterAllowance).toFixed(2));
  const batteryDirectCost = Number(battery.directCost);
  const combinedDirectCost = Number((pvDirectExcludingInverter + batteryDirectCost + pvInverterAllowance).toFixed(2));
  const pvRebate = Number(pv.rebateValue);
  const batteryRebate = Number(battery.rebateValue);
  const combinedRebate = Number((pvRebate + batteryRebate).toFixed(2));
  const pvNetCost = Number((pvDirectExcludingInverter - pvRebate).toFixed(2));
  const batteryNetCost = Number((batteryDirectCost - batteryRebate).toFixed(2));
  const totalCost = Number((pvNetCost + batteryNetCost + pvInverterAllowance).toFixed(2));

  return {
    ...(control as GpControlRow),
    exactSource: {
      section: approved.batteryBrand.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      sectionLabel: approved.batteryBrand,
      headers: comboHeaders,
      values: [
        approved.site, String(approved.sourceRow), approved.pvBrand, String(approved.panelCount), String(approved.systemSizeKw), approved.pvInverter,
        approved.batteryBrand, String(approved.batterySizeKwh), approved.batteryInverter, currency(totalCost), currency(pvInverterAllowance),
        currency(control.fullPrice), currency(control.repPrice), currency(control.minimumPrice), percent(control.fullPercent), percent(control.repPercent), percent(control.minimumPercent),
        currency(control.fullGp), currency(control.repGp), currency(control.minimumGp), currency(pvDirectExcludingInverter), currency(batteryDirectCost), currency(combinedDirectCost),
        currency(pvRebate), currency(batteryRebate), currency(combinedRebate), currency(pvNetCost), currency(batteryNetCost),
      ],
    },
  };
}

const approvedComboIndex = new Map(approvedComboSource.combos.map((row) => [`${row.site}:${row.sourceRow}`, row]));
const comboRows = gpControlSource.combos.map((row) => {
  const approved = approvedComboIndex.get(`${row.siteType === "Business" ? "Commercial" : "Residential"}:${row.sourceRow}`);
  if (!approved) throw new Error(`Missing approved Combo source for ${row.sourceSheet} row ${row.sourceRow}`);
  return comboRow(row, approved);
});

const inventoryCommsCoverage: InventoryCommsCoverage[] = commissionablePanelInventory.map((item) => ({
  inventoryProductId: item.id,
  productType: "PV",
  brand: item.brand,
  product: item.product,
  specification: item.specification,
  lastUpdated: item.lastChanged,
}));

export function GpProtectionData() {
  return <GpProtectionCalculator rows={[...batteryRows, ...pvRows, ...comboRows, ...cabinetRows]} inventoryCommsCoverage={inventoryCommsCoverage} sourceVersion={`${batterySource.source.sourceVersion} + ${pvSource.source.sourceVersion} + combo-pricing-by-brand-2026-10-22 + cabinet-storage-battery-only-2026-10-24`} sourceUpdatedOn="2026-10-24" />;
}
