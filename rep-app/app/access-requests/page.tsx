import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { isRepId } from "../../lib/supabase";
import { formatSydneyTime } from "../../lib/sydney-time";
import {
  readRows,
  workspaceSession,
  pageNumber,
  textParam,
  type Params,
} from "../../lib/sales-pages";
import { Pager, Workspace } from "../workspace";
import { ApprovalForm } from "../approval-form";

type Row = {
  request_id: string;
  requester_name: string;
  section: string;
  access_level: string;
  reason: string;
  created_at: string;
  confirmed_at: string | null;
  confirmer_name: string | null;
};
export default async function Requests({
  searchParams,
}: {
  searchParams: Promise<Params>;
}) {
  const session = await workspaceSession(),
    params = await searchParams;
  const id = textParam(params, "id"),
    page = pageNumber(params);
  if (id && !isRepId(id)) notFound();
  const director = session.kind === "ok" && session.role === "director";
  const rows = await readRows<Row>(
    session,
    "yello_access_requests",
    { p_id: id ?? null, p_offset: id ? 0 : (page - 1) * 25 },
    (r) =>
      [
        "request_id",
        "requester_name",
        "section",
        "access_level",
        "reason",
        "created_at",
      ].every((k) => typeof r[k] === "string"),
  );
  if (id && rows && rows[0]?.request_id !== id) notFound();
  return (
    <Workspace
      session={session}
      active="/access-requests"
      title="Sales access requests"
      description={
        director
          ? "Confirm the business need before the Administrator makes a grant."
          : "Request ongoing access to a Sales board or section."
      }
    >
      {id && (
        <p className="section-links">
          <a href="/access-requests">All access requests</a>
        </p>
      )}
      {rows === null ? (
        <p className="notice" role="alert">
          Access requests are temporarily unavailable.
        </p>
      ) : (
        <>
          {!id && !director && (
            <article className="detail-card allocation-card">
              <h2>New access request</h2>
              <ApprovalForm id={randomUUID()} mode="request-access" />
            </article>
          )}
          {rows.slice(0, 25).map((r) => (
            <article className="detail-card allocation-card" key={r.request_id}>
              <h2>
                {id ? (
                  r.section
                ) : (
                  <a href={"/access-requests?id=" + r.request_id}>
                    {r.section}
                  </a>
                )}
              </h2>
              <p>
                {r.confirmed_at
                  ? "Awaiting Administrator"
                  : "Awaiting Management"}
              </p>
              <dl>
                <div>
                  <dt>Requested by</dt>
                  <dd>
                    {r.requester_name} · {formatSydneyTime(r.created_at)}
                  </dd>
                </div>
                <div>
                  <dt>Access required</dt>
                  <dd>{r.access_level}</dd>
                </div>
                <div>
                  <dt>Business reason</dt>
                  <dd>{r.reason}</dd>
                </div>
                {r.confirmed_at && (
                  <div>
                    <dt>Confirmed by</dt>
                    <dd>
                      {r.confirmer_name} · {formatSydneyTime(r.confirmed_at)}
                    </dd>
                  </div>
                )}
              </dl>
              {director && id && !r.confirmed_at && (
                <ApprovalForm id={id} mode="confirm-access" />
              )}
            </article>
          ))}
          {!rows.length && <p className="empty">No access requests to show.</p>}
          {!id && (
            <Pager
              page={page}
              more={rows.length > 25}
              path="/access-requests"
            />
          )}
        </>
      )}
    </Workspace>
  );
}
