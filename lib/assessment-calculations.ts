function finiteNonNegative(value:number, name:string) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) throw new Error(`${name} must be a non-negative number.`);
  return number;
}

export function calculateAverageUsageRate({ usageCharges, importedKwh }:{ usageCharges:number; importedKwh:number }) {
  const charges = finiteNonNegative(usageCharges, "usageCharges");
  const usage = finiteNonNegative(importedKwh, "importedKwh");
  if (usage === 0) return null;
  return charges / usage;
}

export function calculateFullSiteUsage({ gridImportKwh, estimatedSolarProductionKwh, netExportKwh, removeExistingSolar }:{ gridImportKwh:number; estimatedSolarProductionKwh:number; netExportKwh:number; removeExistingSolar:boolean }) {
  const gridImport = finiteNonNegative(gridImportKwh, "gridImportKwh");
  if (!removeExistingSolar) return gridImport;
  const production = finiteNonNegative(estimatedSolarProductionKwh, "estimatedSolarProductionKwh");
  const exportKwh = finiteNonNegative(netExportKwh, "netExportKwh");
  const solarUsedOnSite = Math.max(0, production - exportKwh);
  return gridImport + solarUsedOnSite;
}

export function panelOutputFactor(year:number, { firstYearDegradation = 0.01, annualDegradation = 0.004 }:{ firstYearDegradation?:number; annualDegradation?:number } = {}) {
  const projectionYear = Math.max(1, Math.trunc(Number(year)));
  const first = 1 - finiteNonNegative(firstYearDegradation, "firstYearDegradation");
  const annual = 1 - finiteNonNegative(annualDegradation, "annualDegradation");
  return first * Math.pow(annual, projectionYear - 1);
}

export function inflatedValue(baseValue:number, year:number, annualInflation = 0.04) {
  const base = finiteNonNegative(baseValue, "baseValue");
  const projectionYear = Math.max(1, Math.trunc(Number(year)));
  const inflation = finiteNonNegative(annualInflation, "annualInflation");
  return base * Math.pow(1 + inflation, projectionYear - 1);
}
