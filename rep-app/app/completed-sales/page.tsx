import { notFound } from "next/navigation";
import {
  aud,
  type Params,
  pageNumber,
  readRows,
  textParam,
  workspaceSession,
} from "../../lib/sales-pages";
import { Workspace, Pager } from "../workspace";

type Sale = {
  sale_id: string;
  client: string;
  rep: string;
  completed_on: string;
  system_description: string;
  signed_total_cents: number;
  lead_id: string | null;
};
export default async function CompletedSales({
  searchParams,
}: {
  searchParams: Promise<Params>;
}) {
  const session = await workspaceSession();
  const params = await searchParams;
  const id = textParam(params, "id"),
    page = pageNumber(params);
  const rows = await readRows<Sale>(
    session,
    "yello_completed_sales",
    { p_id: id ?? null, p_offset: id ? 0 : (page - 1) * 25 },
    (r) =>
      ["sale_id", "client", "rep", "system_description", "completed_on"].every(
        (k) => typeof r[k] === "string",
      ) &&
      Number.isSafeInteger(r.signed_total_cents) &&
      (r.lead_id === null || typeof r.lead_id === "string"),
  );
  const sale = rows?.[0];
  if (id && rows && (!sale || sale.sale_id !== id)) notFound();
  const director = session.kind === "ok" && session.role === "director";
  return (
    <Workspace
      session={session}
      active="/completed-sales"
      title="Completed sales"
      description={
        director ? "Sales completed by all reps" : "Sales you completed"
      }
    >
      {id && (
        <p className="section-links">
          <a href="/completed-sales">All completed sales</a>
        </p>
      )}
      {rows === null ? (
        <p className="notice" role="alert">
          Completed sales are temporarily unavailable.
        </p>
      ) : !sale ? (
        <p className="empty">No completed sales to show.</p>
      ) : id ? (
        <article className="detail-card">
          <h2>{sale.client}</h2>
          <dl>
            {[
              ["Sale ID", sale.sale_id],
              ["Sales rep", sale.rep],
              ["Completed", sale.completed_on],
              ["System", sale.system_description],
              ["Signed total", aud.format(sale.signed_total_cents / 100)],
            ].map(([key, value]) => (
              <div key={key}>
                <dt>{key}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          {sale.lead_id && (
            <p className="section-links">
              <a href={"/documents?client=" + encodeURIComponent(sale.lead_id)}>
                View client files
              </a>
            </p>
          )}
        </article>
      ) : (
        <div className="register">
          <table>
            <thead>
              <tr>
                <th>Client</th>
                <th>Sale ID</th>
                <th>Sales rep</th>
                <th>Completed</th>
                <th>Signed total</th>
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, 25).map((s) => (
                <tr key={s.sale_id}>
                  <th scope="row">
                    <a
                      href={
                        "/completed-sales?id=" + encodeURIComponent(s.sale_id)
                      }
                    >
                      {s.client}
                    </a>
                  </th>
                  <td>{s.sale_id}</td>
                  <td>{s.rep}</td>
                  <td>{s.completed_on}</td>
                  <td>{aud.format(s.signed_total_cents / 100)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!id && rows && (
        <Pager path="/completed-sales" page={page} more={rows.length > 25} />
      )}
    </Workspace>
  );
}
