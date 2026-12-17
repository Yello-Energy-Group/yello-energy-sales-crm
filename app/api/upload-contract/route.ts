import { support, fileIssue } from "@/components/support-files";
import { hostedReview } from "@/lib/hosting/profile";
import { privateHeaders } from "@/lib/hosting/responses";
import { assignments, currentAdmission, requestToken, reviewConfig, sameOrigin, verifyReview } from "@/lib/hosting/session";

const reply = (data: unknown, status = 200) => Response.json(data, { status, headers: privateHeaders });
export async function POST(request: Request) {
  const config = reviewConfig();
  if (!hostedReview || !config || !sameOrigin(request.headers, config)) return reply(null,403);
  const type = request.headers.get("content-type");
  const limit = 4194304 + 65536;
  if (!type?.startsWith("multipart/form-data;") || !request.body ||
      Number(request.headers.get("content-length")) > limit) return reply(null,400);
  try {
    const token = requestToken(request.headers);
    const admission = await verifyReview(config, token);
    const kind = currentAdmission(admission);
    if (kind !== "admitted" && kind !== "excluded") return reply(null,403);
    const reader = request.body.getReader();
    const parts: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) { await reader.cancel(); return reply(null,413); }
      parts.push(value);
    }
    const form = await new Response(Buffer.concat(parts), { headers: {"Content-Type": type} }).formData();
    const allowed = new Set(["client","fields","lead","pdf","review","revision","sale",...support.flatMap(([label])=>[label,"verified-"+label])]);
    for (const k of form.keys()) if (!allowed.has(k) || form.getAll(k).length!==1) return reply(null,400);
    const pdf = form.get("pdf");
    const revision = Number(form.get("revision"));
    if (!(pdf instanceof File) || pdf.type !== "application/pdf" || pdf.size > 4194304 ||
        !Number.isSafeInteger(revision) || revision < 1) return reply(null,400);
    const exact = async () => (await assignments(config, token, admission)).find(row =>
      row.sale === form.get("sale") && row.lead === form.get("lead") && row.client === form.get("client") &&
      !row.sale.startsWith("HIST-TEST-"));
    const scope = await exact();
    if (!scope) return reply(null,403);
    const fields = JSON.parse(String(form.get("fields")));
    const name = String(fields.clientName).trim().split(/\s+/)[0].toLowerCase();
    if (!name || !pdf.name.toLowerCase().includes(name) || !/(contract|proposal|signed).*\.pdf$/i.test(pdf.name))
      return reply(null,400);
    const review = JSON.parse(String(form.get("review")));
    if (!review || Object.keys(review).sort().join() !== "checks,date" ||
        fileIssue(form,fields.clientName,fields.strata,pdf)) return reply(null,400);
    const evidence:Record<string,unknown> = {};
    for (const [label] of support) {
      const file = form.get(label);
      if (file instanceof File && file.size)
        evidence[label] = {verified:true,filename:file.name,file:Buffer.from(await file.arrayBuffer()).toString("base64")};
    }
    const response = await fetch("https://bbkgwqoigmznxirztkii.supabase.co/rest/v1/rpc/yello_upload_contract", {
      method:"POST", cache:"no-store", redirect:"error", signal:AbortSignal.timeout(20000),
      headers:{ apikey:config.key, Authorization:"Bearer "+token, "Content-Type":"application/json" },
      body:JSON.stringify({p_sale:scope.sale,p_lead:scope.lead,p_client:scope.client,p_revision:revision,
        p_pdf:Buffer.from(await pdf.arrayBuffer()).toString("base64"),p_fields:fields,p_review:{...review,evidence}})
    });
    if (!response.ok) return reply(null,409);
    const result = await response.json();
    if (typeof result?.saved !== "string" || !await exact() || currentAdmission(admission) !== kind) return reply(null,403);
    return reply({saved:true});
  } catch { return reply(null,503); }
}
