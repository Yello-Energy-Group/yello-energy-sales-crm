export const STC_PLANNING_RATE: number;
export const PRC_PLANNING_RATE: number;
export function solarZoneForPostcode(postcode: number): { zone: number; rating: number };
export function calculatePvStc(input: { installationDate: string; postcode: number; capacityKw: number; rate?: number; fees?: number }): { zone:number; rating:number; deemingYears:number; certificates:number; proceeds:number; reviewRequired:boolean };
export function calculateBatteryStc(input: { installationDate:string; nominalKwh:number; usableKwh:number; rate?:number; fees?:number; assignedTo?:"Yello"|"Supplier" }): { factor:number; weightedKwh:number; certificates:number; grossProceeds:number; retainedProceeds:number };
export function calculateBess4Prc(input: Record<string, unknown>): any;
export function calculateBess2PlanningEstimate(input: { nominalKwh:number; inverterKw:number; network:string; rate?:number; fees?:number }): any;
export function calculateBess4PlanningEstimate(input: { implementationDate:string; nominalKwh:number; inverterKw:number; newPv:boolean; newPvKw:number; network:string; rate?:number; fees?:number }): any;
