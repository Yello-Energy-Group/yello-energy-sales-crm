import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import {
  type Params,
  textParam,
  pageNumber,
  workspaceSession,
} from "../../lib/sales-pages";
import { activity, deals } from "../../lib/pipeline";
import { isLeadId } from "../../lib/supabase";
import { Pager, Workspace } from "../workspace";
import { WorkForm } from "../work-form";
import { ActivityList } from "../activity-list";
export default async function Deals({
  searchParams,
}: {
  searchParams: Promise<Params>;
}) {
  const session = await workspaceSession(),
    params = await searchParams,
    id = textParam(params, "id"),
    page = pageNumber(params);
  if (id && !isLeadId(id)) notFound();
  const rows = await deals(session, id ?? null, id ? 1 : page);
  if (id && rows && !rows.length) notFound();
  const deal = id ? rows?.[0] : null;
  const events = deal ? await activity(session, deal.lead_id, page) : null;
  return (
    <Workspace
      active="/deals"
      session={session}
      title={deal ? deal.client : "Deals"}
      description={
        deal ? deal.lead_id : "Qualified leads and their next actions"
      }
    >
      {rows === null ? (
        <p role="alert">Deals are temporarily unavailable.</p>
      ) : deal ? (
        <>
          <p className="section-links">
            <a href="/deals">All deals</a>
            <a href={"/pricelist?id=" + deal.lead_id}>Open deal pricelist</a>
          </p>
          <section className="detail-card">
            <h2>{deal.stage}</h2>
            <p>
              {deal.rep ?? "Unassigned"} · {deal.next_action}
            </p>
            {deal.editable && (
              <WorkForm
                key={deal.revision}
                event={randomUUID()}
                id={deal.lead_id}
                mode="deal"
                screen="deal"
                expected={String(deal.revision)}
                current={deal.stage}
                previous={deal.next_action}
              />
            )}
          </section>
          {deal.editable && (
            <section className="detail-card">
              <h2>Record communication</h2>
              <WorkForm
                key={events?.[0]?.created_at ?? "new"}
                event={randomUUID()}
                id={deal.lead_id}
                mode="contact"
                screen="deal"
              />
            </section>
          )}
          <section className="detail-card">
            <h2>Deal history</h2>
            <ActivityList rows={events} />
            <Pager
              page={page}
              more={!!events && events.length > 25}
              path="/deals"
              query={{ id: deal.lead_id }}
            />
          </section>
        </>
      ) : !rows.length ? (
        <p className="empty">No qualified deals yet.</p>
      ) : (
        <>
          <div className="register">
            <table>
              <thead>
                <tr>
                  <th>Client</th>
                  <th>Sales rep</th>
                  <th>Stage</th>
                  <th>Next action</th>
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, 25).map((d) => (
                  <tr key={d.lead_id}>
                    <th scope="row">
                      <a href={"/deals?id=" + d.lead_id}>{d.client}</a>
                    </th>
                    <td>{d.rep ?? "Unassigned"}</td>
                    <td>{d.stage}</td>
                    <td>{d.next_action}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager page={page} more={rows.length > 25} path="/deals" />
        </>
      )}
    </Workspace>
  );
}
