import { notFound } from "next/navigation";
import { isRepId } from "../../lib/supabase";
import { formatSydneyTime } from "../../lib/sydney-time";
import {
  aud,
  readRows,
  workspaceSession,
  pageNumber,
  textParam,
  type Params,
} from "../../lib/sales-pages";
import { Pager, Workspace } from "../workspace";
import { ApprovalForm } from "../approval-form";

type Row = {
  id: string;
  deal: string;
  client: string;
  system: string;
  rep: string;
  selling: number;
  requested: number | null;
  submitted: string | null;
  evidence: string | null;
  reason: string | null;
  decision: string | null;
  decider: string | null;
  decided: string | null;
  can_submit: boolean;
  protection?: string;
  version?: string;
  decision_note?: string;
};
export default async function Prices({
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
    "yello_price_quotes",
    { p_id: id ?? null, p_offset: id ? 0 : (page - 1) * 25 },
    (r) =>
      ["id", "deal", "client", "system", "rep"].every(
        (k) => typeof r[k] === "string",
      ) &&
      Number.isSafeInteger(r.selling) &&
      typeof r.can_submit === "boolean",
  );
  if (id && rows && rows[0]?.id !== id) notFound();
  return (
    <Workspace
      session={session}
      active="/price-approvals"
      title="Price approvals"
      description="Test quotes only. Use the existing manual approval process for customer discounts."
    >
      {id && (
        <p className="section-links">
          <a href="/price-approvals">All price approvals</a>
        </p>
      )}
      {rows === null ? (
        <p className="notice" role="alert">
          Price approvals are temporarily unavailable.
        </p>
      ) : (
        <>
          {rows.slice(0, 25).map((q) => (
            <article className="detail-card allocation-card" key={q.id}>
              <h2>
                {id ? (
                  q.client
                ) : (
                  <a href={"/price-approvals?id=" + q.id}>{q.client}</a>
                )}
              </h2>
              <p>
                {q.decision ??
                  (q.submitted
                    ? "Pending Management Review"
                    : "Available for price request")}
              </p>
              <dl>
                <div>
                  <dt>Deal</dt>
                  <dd>
                    {q.deal} · {q.system}
                  </dd>
                </div>
                <div>
                  <dt>Rep-approved price</dt>
                  <dd>{aud.format(q.selling / 100)}</dd>
                </div>
                {q.requested !== null && (
                  <div>
                    <dt>Customer requested price</dt>
                    <dd>{aud.format(q.requested / 100)}</dd>
                  </div>
                )}
                {id && q.submitted && (
                  <>
                    <div>
                      <dt>Submitted by</dt>
                      <dd>
                        {q.rep} · {formatSydneyTime(q.submitted)}
                      </dd>
                    </div>
                    <div>
                      <dt>Request reason</dt>
                      <dd>
                        {q.reason} · {q.evidence}
                      </dd>
                    </div>
                  </>
                )}
                {id && director && q.protection && (
                  <div>
                    <dt>GP protection review</dt>
                    <dd>
                      {q.protection} · {q.version}
                    </dd>
                  </div>
                )}
                {q.decided && (
                  <div>
                    <dt>Decided by</dt>
                    <dd>
                      {q.decider} · {formatSydneyTime(q.decided)}
                    </dd>
                  </div>
                )}
                {id && director && q.decision_note && (
                  <div>
                    <dt>Management decision note</dt>
                    <dd>{q.decision_note}</dd>
                  </div>
                )}
              </dl>
              {id && q.can_submit && (
                <ApprovalForm
                  id={id}
                  mode="request-price"
                  selling={q.selling}
                />
              )}
              {id && director && q.submitted && !q.decision && (
                <ApprovalForm id={id} mode="decide-price" />
              )}
            </article>
          ))}
          {!rows.length && <p className="empty">No deal quotes to show.</p>}
          {!id && (
            <Pager
              page={page}
              more={rows.length > 25}
              path="/price-approvals"
            />
          )}
        </>
      )}
    </Workspace>
  );
}
