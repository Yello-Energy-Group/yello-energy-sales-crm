"use client";

import { crmDateFormatter } from "@/lib/crm-date.mjs";
import { CrmScrollArea } from "@/components/crm-scroll-area";
import Link from "@/components/review-link";
import type { MeetingReminder } from "@/lib/meeting-reminders";
import styles from "./rep-overview.module.css";

const reminderTime = crmDateFormatter({
  day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Australia/Sydney",
});

export function MeetingReminderLog({ scheduled, posted }: {
  scheduled: readonly MeetingReminder[];
  posted: readonly MeetingReminder[];
}) {
  const entries = [...scheduled, ...posted];

  return <details className={styles.meetingReminderLog}>
    <summary>Meeting Reminder Log <strong>{entries.length}</strong></summary>
    {entries.length > 0 ? <CrmScrollArea className={styles.meetingReminderRows} aria-label="Meeting reminder history">
      <table className="crm-front-register">
        <thead><tr><th scope="col">Notification</th><th scope="col">Reminder Time</th><th scope="col">Status</th></tr></thead>
        <tbody>{entries.map((entry) => <tr key={entry.id}>
          <th scope="row"><Link href={entry.href}>{entry.title}</Link></th>
          <td><time dateTime={entry.at} title={entry.postedAt ? "Posted " + reminderTime.format(new Date(entry.postedAt)) : undefined}>{reminderTime.format(new Date(entry.at))}</time></td>
          <td>{entry.postedAt ? "Posted" : "Scheduled"}</td>
        </tr>)}</tbody>
      </table>
    </CrmScrollArea> : <p>No meeting reminders scheduled or posted.</p>}
  </details>;
}
