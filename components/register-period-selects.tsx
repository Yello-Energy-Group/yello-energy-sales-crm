"use client";

import { registerMonths, registerYears } from "@/lib/register-period";

type RegisterPeriodProps = {
  month: string;
  year: string;
  onMonth: (month: string) => void;
  onYear: (year: string) => void;
  dates?: readonly (string | undefined)[];
  className?: string;
};

export function RegisterPeriodSelects({ month, year, onMonth, onYear, dates, className }: RegisterPeriodProps) {
  return <>
    <label className={className}><span>Month</span><select value={month} onChange={event => onMonth(event.target.value)}>
      <option value="">All Months</option>
      {registerMonths.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select></label>
    <label className={className}><span>Year</span><select value={year} onChange={event => onYear(event.target.value)}>
      <option value="">All Years</option>
      {registerYears(dates).map(option => <option key={option} value={option}>{option}</option>)}
    </select></label>
  </>;
}
