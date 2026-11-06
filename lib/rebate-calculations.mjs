export const STC_PLANNING_RATE = 42;
export const PRC_PLANNING_RATE = 2;
export const CABINET_PLANNING_USABLE_FACTOR = 0.9;

export function selectCabinetInverterForFullPrc(nominalKwh, compatibleInverterSizesKw) {
  if (!(nominalKwh > 0)) throw new Error("Enter the nominal cabinet capacity");
  if (!Array.isArray(compatibleInverterSizesKw) || compatibleInverterSizesKw.length === 0) throw new Error("Provide compatible inverter sizes");
  const usableKwh = nominalKwh * CABINET_PLANNING_USABLE_FACTOR;
  const minimumInverterKw = usableKwh / 4;
  const approvedSizes = [...new Set(compatibleInverterSizesKw.map(Number))].filter((value) => Number.isFinite(value) && value > 0).sort((a, b) => a - b);
  const selectedInverterKw = approvedSizes.find((value) => value >= minimumInverterKw) ?? null;
  return { nominalKwh, usableKwh, minimumInverterKw, selectedInverterKw, compatibleInverterSizesKw: approvedSizes };
}

const zones = [
  [2000,2355,3,1.382],[2356,2357,2,1.536],[2358,2384,3,1.382],[2385,2389,2,1.536],
  [2390,2395,3,1.382],[2396,2397,2,1.536],[2398,2399,3,1.382],[2400,2400,2,1.536],
  [2401,2404,3,1.382],[2405,2407,2,1.536],[2408,2544,3,1.382],[2545,2554,4,1.185],
  [2555,2627,3,1.382],[2628,2628,4,1.185],[2629,2629,3,1.382],[2630,2639,4,1.185],
  [2640,2816,3,1.382],[2817,2817,2,1.536],[2818,2820,3,1.382],[2821,2829,2,1.536],
  [2830,2830,3,1.382],[2831,2841,2,1.536],[2842,2872,3,1.382],[2873,2873,2,1.536],
  [2874,2877,3,1.382],[2878,2889,2,1.536],[2890,2999,3,1.382],
];

const batteryFactors = [
  ["2025-07-01",9.3],["2026-01-01",8.4],["2026-05-01",6.8],["2027-01-01",5.7],
  ["2027-07-01",5.2],["2028-01-01",4.6],["2028-07-01",4.1],["2029-01-01",3.6],
  ["2029-07-01",3.1],["2030-01-01",2.6],["2030-07-01",2.1],
];

function validDate(value) {
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) throw new Error("Enter a valid installation date");
  return date;
}

export function solarZoneForPostcode(postcode) {
  if (!Number.isInteger(postcode)) throw new Error("Enter a whole NSW postcode");
  const found = zones.find(([from,to]) => postcode >= from && postcode <= to);
  if (!found) throw new Error("Postcode is outside the controlled NSW zone table");
  return { zone: found[2], rating: found[3] };
}

export function calculatePvStc({ installationDate, postcode, capacityKw, rate = STC_PLANNING_RATE, fees = 0 }) {
  const date = validDate(installationDate);
  const year = date.getUTCFullYear();
  if (year < 2021 || year > 2030) throw new Error("Installation date is outside the supported STC scheme period");
  if (!(capacityKw > 0 && capacityKw <= 200)) throw new Error("PV capacity must be above 0 and no more than 200 kW");
  if (rate < 0 || fees < 0) throw new Error("Rate and fees cannot be negative");
  const { zone, rating } = solarZoneForPostcode(postcode);
  const deemingYears = 2031 - year;
  const certificates = Math.floor(Number((capacityKw * rating * deemingYears).toFixed(9)));
  return { zone, rating, deemingYears, certificates, proceeds: certificates * rate - fees, reviewRequired: capacityKw > 100 };
}

export function calculateBatteryStc({ installationDate, nominalKwh, usableKwh, rate = STC_PLANNING_RATE, fees = 0, assignedTo = "Yello" }) {
  const date = validDate(installationDate);
  if (date < new Date("2025-07-01T00:00:00Z") || date > new Date("2030-12-31T00:00:00Z")) throw new Error("Installation date is outside the supported battery STC period");
  if (!(nominalKwh >= 5 && nominalKwh <= 100)) throw new Error("Nominal capacity must be between 5 and 100 kWh");
  if (!(usableKwh > 0 && usableKwh <= nominalKwh)) throw new Error("Usable capacity must be above 0 and not exceed nominal capacity");
  if (rate < 0 || fees < 0) throw new Error("Rate and fees cannot be negative");
  const iso = installationDate;
  const factor = [...batteryFactors].reverse().find(([from]) => iso >= from)?.[1];
  if (!factor) throw new Error("No controlled battery factor exists for this date");
  const capped = Math.min(usableKwh, 50);
  const weightedKwh = iso < "2026-05-01" ? capped : Math.min(capped,14) + Math.max(Math.min(capped,28)-14,0)*0.6 + Math.max(capped-28,0)*0.15;
  const certificates = Math.floor(Number((weightedKwh * factor).toFixed(9)));
  const grossProceeds = certificates * rate;
  const retainedProceeds = assignedTo === "Supplier" ? 0 : grossProceeds - fees;
  return { factor, weightedKwh, certificates, grossProceeds, retainedProceeds };
}

export function calculateBess4Prc(input) {
  const date = validDate(input.implementationDate);
  const blockers = [];
  if (date < new Date("2026-09-07T00:00:00Z") || date > new Date("2030-12-31T00:00:00Z")) blockers.push("Implementation date outside supported rules");
  if (!input.nswNetworkConfirmed) blockers.push("NSW network / NMI not confirmed");
  if (!input.businessSite) blockers.push("Business site not confirmed");
  if (!input.notDataCentre) blockers.push("Residential / data-centre exclusion not met");
  if (!input.noPriorBess45) blockers.push("Prior BESS4 / BESS5 exists or is unconfirmed");
  if (!input.approvedBattery) blockers.push("Approved battery listing not confirmed");
  if (!(input.usableKwh > 20 && input.usableKwh <= 200)) blockers.push("Usable capacity must be above 20 and no more than 200 kWh");
  if (!(input.inverterKw > 0) || input.usableKwh > 6 * input.inverterKw) blockers.push("Battery capacity exceeds 6 × inverter output");
  if (input.newPv && input.newPvKw < input.usableKwh * 0.25) blockers.push("New PV is below 25% of usable battery capacity");
  if (!(input.customerPaymentExGst >= 5000)) blockers.push("Customer net payment must be at least $5,000 ex GST");
  const confirmations = ["internetControl","warranty","behindMeter","approvedInstaller","licensedPerson","planningApproval","networkApproval","factSheet","acpAccredited","capacityHolder","lawfulActivity","noProhibitedActivity"];
  for (const key of confirmations) if (!input[key]) blockers.push(`Required control missing: ${key}`);
  if (!["Ausgrid","Endeavour Energy","Essential Energy"].includes(input.network)) blockers.push("Select a supported NSW distribution network");
  if (blockers.length) return { status: "blocked", blockers, certificates: null, proceeds: null };
  const eligibleKwh = Math.min(input.usableKwh, 4 * input.inverterKw);
  const factor = input.newPv ? 0.1 : 0.067;
  const demandKw = eligibleKwh <= 50 ? eligibleKwh*factor*0.5 : eligibleKwh <= 100 ? 50*factor*0.5+(eligibleKwh-50)*factor*0.7 : eligibleKwh*factor;
  const networkLossFactor = input.network === "Ausgrid" ? 1.04 : 1.05;
  const certificates = Math.floor(Number((demandKw * 6 * 15 * networkLossFactor * 10).toFixed(9)));
  const rate = input.rate ?? PRC_PLANNING_RATE;
  const fees = input.fees ?? 0;
  if (rate < 0 || fees < 0) throw new Error("Rate and fees cannot be negative");
  return { status: "estimate", blockers: [], eligibleKwh, factor, demandKw, networkLossFactor, certificates, proceeds: certificates * rate - fees };
}

function prcNetworkLossFactor(network) {
  if (network === "Ausgrid") return 1.04;
  if (network === "Endeavour Energy" || network === "Essential Energy") return 1.05;
  throw new Error("Select a supported NSW distribution network");
}

export function calculateBess2PlanningEstimate({ nominalKwh, inverterKw, network, rate = PRC_PLANNING_RATE, fees = 0 }) {
  if (!(nominalKwh > 0)) throw new Error("Enter the nominal battery capacity");
  if (!(inverterKw > 0)) throw new Error("Enter the battery inverter output");
  if (rate < 0 || fees < 0) throw new Error("Rate and fees cannot be negative");
  const estimatedUsableKwh = nominalKwh * 0.9;
  if (!(estimatedUsableKwh > 2 && estimatedUsableKwh <= 50)) throw new Error("Estimated usable capacity must be above 2 kWh and no more than 50 kWh");
  const calculationCapacityKwh = Math.min(estimatedUsableKwh, 28);
  const firmnessFactor = 0.8;
  const responseKw = calculationCapacityKwh * 0.0734 * firmnessFactor;
  const lifetimeCapacity = responseKw * 6 * 6;
  const networkLossFactor = prcNetworkLossFactor(network);
  const certificates = Math.floor(Number((lifetimeCapacity * networkLossFactor * 10).toFixed(9)));
  return { status: "planning-estimate", estimatedUsableKwh, calculationCapacityKwh, firmnessFactor, networkLossFactor, certificates, proceeds: certificates * rate - fees };
}

export function calculateBess4PlanningEstimate({ implementationDate, nominalKwh, inverterKw, newPv, newPvKw, network, rate = PRC_PLANNING_RATE, fees = 0 }) {
  const date = validDate(implementationDate);
  if (date < new Date("2026-09-07T00:00:00Z") || date > new Date("2030-12-31T00:00:00Z")) throw new Error("Implementation date is outside the supported BESS4 rules");
  if (!(nominalKwh > 0)) throw new Error("Enter the nominal battery capacity");
  if (!(inverterKw > 0)) throw new Error("Enter the battery inverter output");
  if (rate < 0 || fees < 0) throw new Error("Rate and fees cannot be negative");
  const estimatedUsableKwh = nominalKwh * 0.9;
  if (!(estimatedUsableKwh > 20 && estimatedUsableKwh <= 200)) throw new Error("Estimated usable capacity must be above 20 kWh and no more than 200 kWh");
  if (estimatedUsableKwh > 6 * inverterKw) throw new Error("Estimated usable capacity exceeds 6 × inverter output");
  if (newPv && !(newPvKw >= estimatedUsableKwh * 0.25)) throw new Error("New solar capacity must be at least 25% of estimated usable battery capacity");
  const calculationCapacityKwh = Math.min(estimatedUsableKwh, 4 * inverterKw);
  const factor = newPv ? 0.1 : 0.067;
  const demandKw = calculationCapacityKwh <= 50
    ? calculationCapacityKwh * factor * 0.5
    : calculationCapacityKwh <= 100
      ? 50 * factor * 0.5 + (calculationCapacityKwh - 50) * factor * 0.7
      : calculationCapacityKwh * factor;
  const networkLossFactor = prcNetworkLossFactor(network);
  const certificates = Math.floor(Number((demandKw * 6 * 15 * networkLossFactor * 10).toFixed(9)));
  return { status: "planning-estimate", estimatedUsableKwh, calculationCapacityKwh, factor, networkLossFactor, certificates, proceeds: certificates * rate - fees };
}
