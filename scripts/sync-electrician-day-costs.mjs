import { readFile, writeFile } from "node:fs/promises";

const sourceUrl = new URL("../data/pricing/pv-prices.2026-10-15.json", import.meta.url);
const snapshot = JSON.parse(await readFile(sourceUrl, "utf8"));

function electricianDays(category, sizeKw) {
  if (category === "Residential PV") return sizeKw <= 20.5 ? 1 : 2;
  if (sizeKw <= 20) return 1;
  if (sizeKw <= 40) return 2;
  if (sizeKw <= 80) return 3;
  if (sizeKw <= 90) return 4;
  return 5;
}

for (const item of snapshot.packages) {
  const days = electricianDays(item.category, item.systemSizeKw);
  item.costs.electricianCostCents = days * 70000;
  item.costs.directCostCents = item.costs.stockCostCents + item.costs.electricianCostCents + item.costs.technicianCostCents + item.costs.commissionCents + item.costs.siteCostCents;
  item.netCostCents = item.costs.directCostCents - item.rebate.stcValueCents;
  item.pricing.fullGpValueCents = item.pricing.fullGpPriceCents - item.netCostCents;
  item.pricing.repGpValueCents = item.pricing.repGpPriceCents - item.netCostCents;
  item.pricing.minimumGpValueCents = item.pricing.minimumGpPriceCents - item.netCostCents;
  item.pricing.fullGpPercent = Math.round(item.pricing.fullGpValueCents / item.pricing.fullGpPriceCents * 100);
  item.pricing.repGpPercent = Math.round(item.pricing.repGpValueCents / item.pricing.repGpPriceCents * 100);
  item.pricing.minimumGpPercent = Math.round(item.pricing.minimumGpValueCents / item.pricing.minimumGpPriceCents * 100);
}

snapshot.source.importedOn = "2026-10-20";
snapshot.source.sourceVersion = "pv-prices-2026-10-20-electrician-days-v2";
await writeFile(sourceUrl, `${JSON.stringify(snapshot, null, 2)}\n`, "utf8");
