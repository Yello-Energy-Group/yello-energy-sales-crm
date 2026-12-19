import { supportFor, fileIssue } from "@/components/support-files";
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
    const pdf = form.get("pdf");
    const revision = Number(form.get("revision"));
    if (!(pdf instanceof File) || pdf.type !== "application/pdf" || pdf.size > 4194304 ||
        !Number.isSafeInteger(revision) || revision < 1) return reply(null,400);
    const exact = async () => (await assignments(config, token, admission)).find(row =>
      row.sale === form.get("sale") && row.lead === form.get("lead") && row.client === form.get("client") &&
      !row.sale.startsWith("HIST-TEST-"));
    const scope = await exact();
    if (!scope) return reply(null,403);
    // Only the current assignment can extend the upload allowlist.
    const support = supportFor(scope.staffEvidence);
    const allowed = new Set(["upload","client","fields","lead","pdf","review","revision","sale",...support.flatMap(([label])=>[label,"verified-"+label])]);
    for (const k of form.keys()) if (!allowed.has(k) || form.getAll(k).length!==1) return reply(null,400);
    const upload = form.has("upload") ? JSON.parse(String(form.get("upload"))) : undefined;
    if (upload !== undefined && (!upload || Object.keys(upload).sort().join()!=="bytes,digest,offset" ||
        typeof upload.digest!=="string" || !/^[0-9a-f]{64}$/.test(upload.digest) ||
        !Number.isSafeInteger(upload.bytes) || upload.bytes<=4194304 || upload.bytes>12582912 ||
        !Number.isSafeInteger(upload.offset) || upload.offset<0 || upload.offset>upload.bytes))
      return reply(null,400);
    const partial = upload && upload.offset<upload.bytes;
    if (partial && (upload.offset%1048576 || pdf.size!==Math.min(1048576,upload.bytes-upload.offset) ||
        Array.from(form.keys()).length!==6)) return reply(null,400);
    if (!partial && (upload ? pdf.size!==0 : !pdf.size)) return reply(null,400);
    let fields, review;
    const evidence:Record<string,unknown> = {};
    if (!partial) {
      fields = JSON.parse(String(form.get("fields")));
      const name = String(fields.clientName).trim().split(/\s+/)[0].toLowerCase();
      if (!name || !pdf.name.toLowerCase().includes(name) || !/(contract|proposal|signed).*\.pdf$/i.test(pdf.name))
        return reply(null,400);
      review = JSON.parse(String(form.get("review")));
      if (!review || !["checks,date","checks,date,verification"].includes(Object.keys(review).sort().join()) ||
          fileIssue(form,fields.clientName,fields.strata,pdf,scope.staffEvidence)) return reply(null,400);
      for (const [label] of support) {
        const file = form.get(label);
        if (file instanceof File && file.size)
          evidence[label] = {verified:true,filename:file.name,file:Buffer.from(await file.arrayBuffer()).toString("base64")};
      }
    }
    const response = await fetch("https://bbkgwqoigmznxirztkii.supabase.co/rest/v1/rpc/yello_upload_contract", {
      method:"POST", cache:"no-store", redirect:"error", signal:AbortSignal.timeout(20000),
      headers:{ apikey:config.key, Authorization:"Bearer "+token, "Content-Type":"application/json" },
      body:JSON.stringify({p_sale:scope.sale,p_lead:scope.lead,p_client:scope.client,p_revision:revision,
        p_pdf:Buffer.from(await pdf.arrayBuffer()).toString("base64"),p_fields:partial?{}:fields,
        p_review:partial?{upload}:{...review,evidence,upload}})
    });
    if (!response.ok) return reply(null,409);
    const result = await response.json();
    const current = await exact();
    if (!current || current.staffEvidence!==scope.staffEvidence || currentAdmission(admission) !== kind) return reply(null,403);
    if (partial) return result?.next===upload.offset+pdf.size ? reply({next:result.next}) : reply(null,409);
    if (typeof result?.saved !== "string") return reply(null,409);
    return reply({saved:true});
  } catch { return reply(null,503); }
}
