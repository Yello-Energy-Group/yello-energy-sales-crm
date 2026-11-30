import { aud, readRows, workspaceSession } from "../../lib/sales-pages";
import { Workspace } from "../workspace";
export default async function Dashboard() {
  const session = await workspaceSession();
  const rows = await readRows<{
    leads: number;
    open_deals: number;
    completed: number;
    signed_cents: number;
  }>(session, "yello_sales_dashboard", {}, (r) =>
    ["leads", "open_deals", "completed", "signed_cents"].every(
      (k) => r[k] != null && Number.isSafeInteger(Number(r[k])),
    ),
  );
  const data = rows?.[0];
  return (
    <Workspace
      active="/dashboard"
      session={session}
      title="Dashboard"
      description={
        session.kind === "ok" && session.role === "director"
          ? "Sales across all reps"
          : "Your sales activity"
      }
    >
      {data ? (
        <div className="metric-grid">
          {[
            ["Leads", data.leads],
            ["Open deals", data.open_deals],
            ["Completed sales", data.completed],
            ["Signed sales total", aud.format(data.signed_cents / 100)],
          ].map(([key, value]) => (
            <article className="detail-card" key={key}>
              <h2>{key}</h2>
              <strong>{value}</strong>
            </article>
          ))}
        </div>
      ) : (
        <p role="alert">Dashboard totals are temporarily unavailable.</p>
      )}
    </Workspace>
  );
}
