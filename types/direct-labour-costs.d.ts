declare module "@/lib/direct-labour-costs.mjs" {
  export const ELECTRICIAN_DAY_RATE_CENTS: number;
  export function calculateElectricianDays(electricianCostCents: number): number;
  export function calculateTechnicianDayRateCents(technicianDays: number, technicianCostCents: number): number;
  export function calculateDirectLabourCostCents(costs: { electricianCostCents: number; technicianCostCents: number }): number;
}
