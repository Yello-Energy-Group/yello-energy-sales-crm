export const ELECTRICIAN_DAY_RATE_CENTS = 70000;

export function calculateElectricianDays(electricianCostCents) {
  if (!Number.isInteger(electricianCostCents) || electricianCostCents < 0) {
    throw new Error("Electrician cost must be a non-negative integer number of cents.");
  }
  if (electricianCostCents % ELECTRICIAN_DAY_RATE_CENTS !== 0) {
    throw new Error("Electrician cost must reconcile to the approved $700 day rate.");
  }
  return electricianCostCents / ELECTRICIAN_DAY_RATE_CENTS;
}

export function calculateTechnicianDayRateCents(technicianDays, technicianCostCents) {
  if (!Number.isInteger(technicianDays) || technicianDays <= 0 || !Number.isInteger(technicianCostCents) || technicianCostCents < 0) {
    throw new Error("Technician days and cost must be valid positive source values.");
  }
  if (technicianCostCents % technicianDays !== 0) {
    throw new Error("Technician cost must reconcile evenly to technician days.");
  }
  return technicianCostCents / technicianDays;
}

export function calculateDirectLabourCostCents({ electricianCostCents, technicianCostCents }) {
  if (![electricianCostCents, technicianCostCents].every(Number.isInteger)) {
    throw new Error("Approved electrician and technician costs are required.");
  }
  return electricianCostCents + technicianCostCents;
}
