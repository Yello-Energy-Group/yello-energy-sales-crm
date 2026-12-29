import { crmDateFormatter } from "./crm-date.mjs";

const sydneyDay = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Australia/Sydney",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const monthName = crmDateFormatter({ timeZone: "UTC", month: "short" });

export const registerMonths = Array.from({ length: 12 }, (_, index) => ({
  value: String(index + 1).padStart(2, "0"),
  label: monthName.format(new Date(Date.UTC(2026, index, 1))),
}));

export function sydneyRecordDate(value?: string) {
  if (!value) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? sydneyDay.format(new Date(timestamp)) : "";
}

export function registerYears(recordDates: readonly (string | undefined)[] = [], now = new Date()) {
  const currentYear = Number(sydneyDay.format(now).slice(0, 4));
  const years = new Set(Array.from({ length: 6 }, (_, index) => String(currentYear + index)));
  for (const date of recordDates) {
    const year = sydneyRecordDate(date).slice(0, 4);
    if (year) years.add(year);
  }
  return [...years].sort();
}

export function fitsRegisterPeriod(value?: string, month = "", year = "") {
  const date = sydneyRecordDate(value);
  return (!month || month === "All" || date.slice(5, 7) === month) &&
    (!year || year === "All" || date.slice(0, 4) === year);
}
