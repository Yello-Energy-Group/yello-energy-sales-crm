import { formRedirect, isSameOrigin, salesSession } from "../../../../lib/session";
import { accessExpiry, assignLead, isLeadId, isLeadStatus, isRepId } from "../../../../lib/supabase";
import { parseSydneyDeadline } from "../../../../lib/sydney-time";

const allocationFields = ["lead_id", "expected_status", "rep_id", "handover_note", "contact_due", "sydney_offset"];
const maxBodyBytes = 8_192;

async function readAllocationForm(request: Request) {
  if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/x-www-form-urlencoded" ||
      !request.body) return null;

  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0;
  let body = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBodyBytes) {
        await reader.cancel();
        return null;
      }
      body += decoder.decode(value, { stream: true });
    }
    body += decoder.decode();
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }

  const form = new URLSearchParams(body);
  const fields = Array.from(form.keys());
  if (fields.length !== allocationFields.length ||
      allocationFields.some((field) => form.getAll(field).length !== 1)) return null;
  return form;
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return new Response(null, { status: 403 });

  const session = await salesSession();
  if (session.kind === "missing") return formRedirect("/");
  if (session.kind === "expired") return formRedirect("/?session=expired");
  if (session.kind === "unavailable") return formRedirect("/lead-management?allocation=unavailable");
  if (session.role !== "allocator") return new Response(null, { status: 403 });

  const form = await readAllocationForm(request);
  const leadId = form?.get("lead_id");
  const status = form?.get("expected_status");
  const repId = form?.get("rep_id");
  const note = form?.get("handover_note");
  const deadline = form ? parseSydneyDeadline(form.get("contact_due") ?? "", form.get("sydney_offset") ?? "") : undefined;
  const selected = leadId && isLeadId(leadId) ? `&lead=${leadId}` : "";
  if (!leadId || !isLeadId(leadId) || !isLeadStatus(status) || !repId || !isRepId(repId) ||
      !note?.trim() || note.length > 500 || note.includes("\0") || deadline === undefined) {
    return formRedirect(`/lead-management?allocation=invalid${selected}`);
  }
  if ((accessExpiry(session.token) ?? 0) <= Date.now()) return formRedirect("/?session=expired");

  const result = await assignLead(session.token, {
    p_lead_id: leadId,
    p_expected_status: status,
    p_rep_id: repId,
    p_handover_note: note.trim(),
    p_contact_deadline: deadline,
  });
  if (result === "denied") return formRedirect("/?session=expired");
  const retainSelection = result !== "assigned" && result !== "stale";
  return formRedirect(`/lead-management?allocation=${result}${retainSelection ? selected : ""}`);
}
