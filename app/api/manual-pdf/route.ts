import { hostedReview } from "@/lib/hosting/profile";
import { privateHeaders } from "@/lib/hosting/responses";
import { assignments, currentAdmission, requestToken, reviewConfig, sameOrigin, verifyReview } from "@/lib/hosting/session";

const reply = (data: unknown, status = 200) => Response.json(data, { status, headers: privateHeaders });
const key = (v: unknown) => typeof v === "string" && v.trim() === v && v.length > 0 && v.length <= 128;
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
    if (!input || Object.keys(input).sort().join() !== "client,lead,review" ||
        !key(input.client) || !key(input.lead)) return reply(null, 400);
    const review = input.review;
    if (review !== null && (!review || Object.keys(review).sort().join() !== "checks,date,digest,id,revision,session" ||
        !key(review.id) || !Number.isSafeInteger(review.revision) || !/^[a-f0-9]{64}$/.test(review.digest)))
      return reply(null, 400);
    const { lead, client } = input;
    const scoped = kind === "excluded";
    const exact = async () => (await assignments(config, token, admission))
      .find(row => row.lead === lead && row.client === client);
    const assigned = scoped ? await exact() : undefined;
    if (scoped && !assigned) return reply(null, 403);
    const response = await fetch("https://bbkgwqoigmznxirztkii.supabase.co/rest/v1/rpc/yello_manual_pdf", {
      method: "POST", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(8000),
      headers: { apikey: config.key, Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: JSON.stringify({ p_lead: input.lead, p_client: input.client, p_review: review }),
    });
    if (!response.ok) return reply(null, 409);
    const result = await response.json();
    if (currentAdmission(admission) !== kind || (assigned && (await exact())?.sale !== assigned.sale))
      return reply(null, 403);

    if (review !== null) return result?.saved === review.id ? reply({ saved: review.id }) : reply(null, 503);
    if (!Array.isArray(result)) return reply(null, 503);
    return reply(result.map(({ id, revision, session, snapshot, sale }) => {
      if ((assigned && assigned.sale !== sale) || !key(id) || !key(sale) || !Number.isSafeInteger(revision) || !key(session) ||
          !snapshot || !Array.isArray(snapshot.outstanding)) throw Error();
      return { id, revision, session, sale, snapshot };
    }));
  } catch { return reply(null, 503); }
}
