"use client";

import { crmDateFormatter } from "@/lib/crm-date.mjs";
import { useState } from "react";
import Link from "@/components/review-link";
import type { DashboardMeeting } from "./rep-dashboard-data";
import styles from "./rep-workspace.module.css";

const sydneyDay = new Intl.DateTimeFormat("sv-SE", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: "Australia/Sydney" });
const monthTitle = crmDateFormatter({ month: "short", year: "numeric", timeZone: "UTC" });
const dayTitle = crmDateFormatter({ weekday: "long", day: "numeric", month: "short", timeZone: "UTC" });
const sydneyTime = new Intl.DateTimeFormat("en-AU", { hour: "numeric", minute: "2-digit", timeZone: "Australia/Sydney" });
const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const dateKey = (date: Date) => date.toISOString().slice(0, 10);
const calendarDate = (day: string) => new Date(day + "T00:00:00Z");

export function RepCalendar({ now, rows, initialDay }: { now: number; rows: readonly DashboardMeeting[]; initialDay?: string }) {
  const [selected, setSelected] = useState(() => initialDay && /^\d{4}-\d{2}-\d{2}$/.test(initialDay) &&
    Number.isFinite(calendarDate(initialDay).getTime()) && dateKey(calendarDate(initialDay)) === initialDay ? initialDay : undefined);
  if (!now) return <p role="status">Loading your calendar…</p>;

  const today = sydneyDay.format(now);
  const day = selected ?? today;
  const start = calendarDate(day.slice(0, 7) + "-01");
  const offset = (start.getUTCDay() + 6) % 7;
  const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0)).getUTCDate();
  const days = Array.from({ length: end }, (_, index) => dateKey(new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), index + 1))));
  const events = new Map<string, DashboardMeeting[]>();
  for (const event of rows) {
    if (!Number.isFinite(Date.parse(event.at))) continue;
    const on = sydneyDay.format(new Date(event.at));
    events.set(on, [...(events.get(on) ?? []), event]);
  }
  const agenda = (events.get(day) ?? []).sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const changeMonth = (difference: number) => {
    const next = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + difference, 1));
    setSelected(dateKey(next));
  };

  return <div className={styles.calendarLayout}>
    <section className={styles.calendarPanel} aria-label="Calendar month">
      <header className={styles.calendarHeading}>
        <button type="button" onClick={() => changeMonth(-1)} aria-label="Previous month">‹</button>
        <h3>{monthTitle.format(start)}</h3>
        <button type="button" onClick={() => setSelected(today)}>Today</button>
        <button type="button" onClick={() => changeMonth(1)} aria-label="Next month">›</button>
      </header>
      <div className={styles.calendarDays}>
        {weekdays.map(label => <span key={label}>{label}</span>)}
        {Array.from({ length: offset }, (_, index) => <span key={index} aria-hidden="true" />)}
        {days.map((date, index) => {
          const count = events.get(date)?.length ?? 0;
          return <button type="button" key={date} aria-label={dayTitle.format(calendarDate(date)) + (count ? `, ${count} scheduled` : "")}
            aria-current={date === today ? "date" : undefined} aria-pressed={date === day} onClick={() => setSelected(date)}>
            {index + 1}{count > 0 && <i aria-hidden="true" />}
          </button>;
        })}
      </div>
    </section>
    <section className={styles.agendaPanel} aria-label="Daily agenda">
      <header className={styles.deskHeading}><h3>{dayTitle.format(calendarDate(day))}</h3><span>Australia/Sydney</span></header>
      {agenda.length ? <ul className={styles.agendaList}>{agenda.map(event => <li key={event.id}>
        <time dateTime={event.at}>{event.dateOnly ? "By " : ""}{sydneyTime.format(new Date(event.at))}</time>
        <Link href={event.href}><strong>{event.title}</strong><span>{event.subtitle}</span></Link>
      </li>)}</ul> : <p className={styles.emptyDesk}>Nothing scheduled.</p>}
    </section>
  </div>;
}
