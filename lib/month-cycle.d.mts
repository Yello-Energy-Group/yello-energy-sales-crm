export type MonthCycle = { month: string; start: string; end: string };
export function getSydneyMonthCycle(reference?: Date): MonthCycle;
export function addCalendarMonths(monthValue: string, amount: number): string;
