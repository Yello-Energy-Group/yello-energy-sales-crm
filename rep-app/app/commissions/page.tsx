import {
  aud,
  type Params,
  readRows,
  pageNumber,
  workspaceSession,
} from "../../lib/sales-pages";
import { Pager, Workspace } from "../workspace";
type Statement = {
  sale_id: string;
  client: string;
  rep: string;
  completed_on: string;
  amount: number | null;
};
export default async function Commissions({
  searchParams,
}: {
  searchParams: Promise<Params>;
}) {
  const session = await workspaceSession(),
    page = pageNumber(await searchParams);
  const rows = await readRows<Statement>(
    session,
    "yello_sales_commissions",
    { p_offset: (page - 1) * 25 },
    (r) =>
      ["sale_id", "client", "rep", "completed_on"].every(
        (k) => typeof r[k] === "string",
      ) &&
      (r.amount === null || Number.isSafeInteger(r.amount)),
  );
  return (
    <Workspace
      active="/commissions"
      session={session}
      title="Commissions"
      description="Published commission amounts for completed sales"
    >
      {rows === null ? (
        <p role="alert">Commissions are temporarily unavailable.</p>
      ) : !rows.length ? (
        <p className="empty">No completed sales to show.</p>
      ) : (
        <>
          <div className="register">
            <table>
              <thead>
                <tr>
                  <th>Client</th>
                  <th>Sales rep</th>
                  <th>Completed</th>
                  <th>Commission</th>
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, 25).map((r) => (
                  <tr key={r.sale_id}>
                    <th>
                      <a
                        href={
                          "/completed-sales?id=" + encodeURIComponent(r.sale_id)
                        }
                      >
                        {r.client}
                      </a>
                    </th>
                    <td>{r.rep}</td>
                    <td>{r.completed_on}</td>
                    <td>
                      {r.amount === null
                        ? "Awaiting published amount"
                        : aud.format(r.amount / 100)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager path="/commissions" page={page} more={rows.length > 25} />
        </>
      )}
    </Workspace>
  );
}
