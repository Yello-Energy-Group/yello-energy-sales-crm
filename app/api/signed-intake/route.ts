import { hostedReview } from "@/lib/hosting/profile";
import { privateHeaders } from "@/lib/hosting/responses";
import { assignments, currentAdmission, requestToken, reviewConfig, sameOrigin, verifyReview, decisionBinding, reviewerQueue } from "@/lib/hosting/session";

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const key = (s: unknown) => typeof s === "string" && s.length <= 128 && !!s.trim() && s.trim() === s;
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: privateHeaders });

export async function POST(request: Request) {
  const config = reviewConfig();
  if (!hostedReview || !config || !sameOrigin(request.headers, config)) return reply(null, 403);
  if (request.headers.get("content-type") !== "application/json" ||
      Number(request.headers.get("content-length")) > 2048) return reply(null, 400);
  try {
    const token = requestToken(request.headers);
    const admission = await verifyReview(config, token);
    const kind = currentAdmission(admission);
    if (kind !== "admitted" && kind !== "excluded") return reply(null, 403);
    const raw = await request.text();
    if (raw.length > 2048) return reply(null, 400);
    const input = JSON.parse(raw);
    if (!input) return reply(null, 400);
    const { mode, lead, client, id } = input;
    const rep = mode === "review" || mode === "declare";
    const write = ["declare", "approve", "return"].includes(mode);
    if ((!rep && !["queue", "approve", "return"].includes(mode)) ||
        (rep ? !key(lead) || !key(client) : lead !== null || client !== null) ||
        (write ? typeof id !== "string" || !uuid.test(id) : id !== null)) return reply(null, 400);
    if (!rep && kind !== "admitted") return reply(null, 403);
    if (Object.keys(input).sort().join() !== (!rep && write ? "binding,client,id,lead,mode" : "client,id,lead,mode"))
      return reply(null, 400);
    if (!rep) {
      const decisions = await reviewerQueue(config, token, admission, mode, id, input.binding);
      if (!decisions) return reply(null, 403);
      return reply(decisions.map(row => ({id:row.id,sale:row.sale,revision:row.revision,client:row.client,
        kind:row.kind,outstanding:row.outstanding,status:row.status,binding:decisionBinding(token,row)})));
    }
    const scoped = kind === "excluded";
    const exact = async () => (await assignments(config, token, admission))
      .find(row => row.lead === lead && row.client === client);
    const assigned = scoped ? await exact() : undefined;
    if (scoped && !assigned) return reply(null, 403);
    const response = await fetch("https://bbkgwqoigmznxirztkii.supabase.co/rest/v1/rpc/yello_signed_intake", {
      method: "POST", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(8000),
      headers: { apikey: config.key, Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify({ p_mode: mode, p_lead: lead, p_client: client, p_id: id }),
    });
    if (!response.ok) return reply(null, 503);
    const rows = await response.json();
    if (currentAdmission(admission) !== kind || (assigned && (await exact())?.sale !== assigned.sale))
      return reply(null, 403);
    if (!Array.isArray(rows) || (write && rows.length !== 1)) return reply(null, 503);
    const output = rows.map(row => {
      if (!row || (assigned && row.sale !== assigned.sale) || typeof row.id !== "string" || !uuid.test(row.id) || (write && row.id !== id) ||
          !key(row.sale) || !key(row.client) || (rep && row.client !== client) ||
          !Number.isSafeInteger(row.revision) || row.revision < 1 || !Array.isArray(row.outstanding) ||
          !row.outstanding.every((v: unknown) => typeof v === "string" && v.trim()) ||
          row.kind !== (row.outstanding.length ? "Management Approval Submission" : "Approved Submission") ||
          !["ready", "pending", "returned", "received"].includes(row.status) ||
          (!row.outstanding.length && !["ready", "received"].includes(row.status)) ||
          (mode === "declare" && row.status === "ready"))
        throw Error();
      return { id: row.id, sale: row.sale, revision: row.revision, client: row.client,
        kind: row.kind, outstanding: row.outstanding, status: row.status };
    });
    return reply(output);
  } catch { return reply(null, 503); }
}
