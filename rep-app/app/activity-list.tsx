import type { Activity } from "../lib/pipeline";
import { formatSydneyTime } from "../lib/sydney-time";
export function ActivityList({
  rows,
  clients = false,
}: {
  rows: Activity[] | null;
  clients?: boolean;
}) {
  if (rows === null)
    return <p role="alert">Activity is temporarily unavailable.</p>;
  if (!rows.length) return <p>No activity recorded yet.</p>;
  return (
    <ol className="activity-list">
      {rows.slice(0, 25).map((r, i) => (
        <li key={i}>
          <strong>
            {clients ? r.client + " · " : ""}
            {r.kind}
          </strong>
          <p>{r.detail}</p>
          <small>
            {r.author_name} · {formatSydneyTime(r.created_at)}
          </small>
        </li>
      ))}
    </ol>
  );
}
