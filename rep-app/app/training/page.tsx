import {
  workspaceSession,
  type Params,
  pageNumber,
  readRows,
} from "../../lib/sales-pages";
import { Pager, Workspace } from "../workspace";
export default async function Training({
  searchParams,
}: {
  searchParams: Promise<Params>;
}) {
  const session = await workspaceSession();
  const page = pageNumber(await searchParams);
  const resources = await readRows<{
    id: string;
    title: string;
    filename: string;
  }>(
    session,
    "yello_sales_training",
    { p_offset: (page - 1) * 25 },
    (r) =>
      typeof r.title === "string" &&
      typeof r.filename === "string" &&
      typeof r.id === "string",
  );
  return (
    <Workspace active="/training" title="Sales training" session={session}>
      {resources === null ? (
        <p role="alert">Training files are temporarily unavailable.</p>
      ) : (
        resources.length > 0 && (
          <section className="detail-card">
            <h2>Training files</h2>
            <ul>
              {resources.slice(0, 25).map((r) => (
                <li key={r.id}>
                  <a download href={"/documents/" + r.id + "/download"}>
                    {r.title}
                  </a>{" "}
                  · {r.filename}
                </li>
              ))}
            </ul>
            <Pager path="/training" page={page} more={resources.length > 25} />
          </section>
        )
      )}
      <section className="detail-card">
        <h2>From lead to deal</h2>
        <p>
          Open an assigned lead, enter its next action and save it as Qualified
          when it is ready for Deal Management. Open the deal to update the
          stage or record a client conversation.
        </p>
        <a href="/rep-leads">My Leads</a>
      </section>
      <section className="detail-card">
        <h2>Pricing a deal</h2>
        <p>
          Open the pricelist from the deal and confirm the site and system
          details. For a customer discount, use the existing manual approval
          process.
        </p>
        <a href="/deals">Deals</a>
      </section>
      <section className="detail-card">
        <h2>Templates and client records</h2>
        <p>
          Download blank templates from Documents. Open a completed sale to find
          its signed value and the client files you can access.
        </p>
        <a href="/documents?scope=template">Shared templates</a>
      </section>
    </Workspace>
  );
}
