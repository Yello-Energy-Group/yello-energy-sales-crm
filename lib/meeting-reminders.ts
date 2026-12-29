import { crmDateFormatter } from "./crm-date.mjs";
import type { Notification } from "./notifications";

export type MeetingReminderBooking = {
  id: string;
  title: string;
  href: string;
  at: string;
  done: boolean;
  dateOnly?: boolean;
  bookedAt?: string;
};

export type MeetingReminder = Notification & {
  bookingAt: string;
  postedAt?: string;
};

const reminderLeadMs = 15 * 60_000;
const storagePrefix = "yeg-meeting-reminders:";
const sydneyDay = new Intl.DateTimeFormat("sv-SE", { dateStyle: "short", timeZone: "Australia/Sydney" });
const sydneyTime = crmDateFormatter({
  day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Australia/Sydney",
});

export function scheduleMeetingReminders(bookings: readonly MeetingReminderBooking[]): MeetingReminder[] {
  return bookings.flatMap((booking) => {
    const start = Date.parse(booking.at);
    if (booking.done || !Number.isFinite(start)) return [];
    const created = Date.parse(booking.bookedAt ?? "");
    const dateOnly = booking.dateOnly === true;
    const name = dateOnly ? "Date-only contact" : "Booking";
    return ([
      { id: "before", due: start - reminderLeadMs, title: name + " · 15-minute reminder" },
      { id: "start", due: start, title: dateOnly ? "Date-only contact due" : "Booked time" },
    ]).filter(({ due }) => !(created > due)).map(({ id, due, title }) => ({
      id: "meeting-reminder:" + booking.id + ":" + booking.at + ":" + id,
      title: title + " · " + booking.title,
      message: (dateOnly ? "Contact by " : "Scheduled for ") + sydneyTime.format(start) + " Sydney time.",
      at: new Date(due).toISOString(),
      bookingAt: booking.at,
      href: booking.href,
    }));
  }).sort((left, right) => left.at.localeCompare(right.at));
}

export function updateMeetingReminderLog(rep: string, bookings: readonly MeetingReminderBooking[], now: number) {
  const key = storagePrefix + rep;
  const scheduled = scheduleMeetingReminders(bookings);
  let posted: MeetingReminder[] = [];
  if (typeof window !== "undefined") {
    try {
      const stored: unknown = JSON.parse(window.localStorage.getItem(key) ?? "[]");
      if (Array.isArray(stored)) posted = stored.filter((item): item is MeetingReminder =>
        Boolean(item && typeof item.id === "string" && typeof item.at === "string" && typeof item.postedAt === "string" && typeof item.bookingAt === "string"));
    } catch {}
  }

  const ids = new Set(posted.map(({ id }) => id));
  const today = sydneyDay.format(now);
  const postedAt = new Date(now).toISOString();
  const newlyDue = scheduled.filter((entry) => {
    const due = Date.parse(entry.at);
    const start = Date.parse(entry.bookingAt);
    return !ids.has(entry.id) && due <= now &&
      (now < start || (due === start && sydneyDay.format(start) === today));
  });

  if (newlyDue.length) {
    posted = [...newlyDue.map(entry => ({ ...entry, postedAt })), ...posted];
    if (typeof window !== "undefined") {
      try { window.localStorage.setItem(key, JSON.stringify(posted)); } catch {}
    }
  }
  posted.sort((left, right) => right.at.localeCompare(left.at));
  return {
    posted,
    scheduled: scheduled.filter(entry => Date.parse(entry.at) > now),
  };
}
