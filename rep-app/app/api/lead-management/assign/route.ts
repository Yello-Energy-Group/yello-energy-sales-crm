import { formRedirect, isSameOrigin, salesSession } from "../../../../lib/session";
import { accessExpiry, assignLead, readAllocationWorkspace, isLeadId, isLeadStatus, isRepId } from "../../../../lib/supabase";
import { parseSydneyDeadline } from "../../../../lib/sydney-time";

import { correctionForm } from "./correction-form";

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

  const json = request.headers.get("accept") === "application/json";
  function next(location: string) {
    return json ? Response.json({ location }) : formRedirect(location);
  }

  const session = await salesSession();
  if (session.kind === "missing") return next("/");
  if (session.kind === "expired") return next("/?session=expired");
  if (session.kind === "unavailable") return next("/lead-management?allocation=unavailable");
  if (session.role !== "allocator") return new Response(null, { status: 403 });

  const sessionToken = session.token;
  const form = await readAllocationForm(request);
  const leadId = form?.get("lead_id");
  const status = form?.get("expected_status");
  const repId = form?.get("rep_id");
  const note = form?.get("handover_note")?.replace(/\r\n?/g, "\n");
  const date = form?.get("contact_due") ?? "";
  const offset = form?.get("sydney_offset") ?? "";
  const selected = leadId && isLeadId(leadId) ? `&lead=${leadId}` : "";

  async function invalid(message: string, field?: string, result = "invalid") {
    const html = request.headers.get("accept")?.includes("text/html");
    if (json && result !== "rep-unavailable") return Response.json({ message, field }, { status: 422 });
    if ((!html && !json) || !form || !leadId || !isLeadStatus(status)) {
      return formRedirect(`/lead-management?allocation=${result}${selected}`);
    }
    const workspace = await readAllocationWorkspace(sessionToken);
    if (workspace.kind === "denied" || (accessExpiry(sessionToken) ?? 0) <= Date.now()) return next("/?session=expired");
    if (workspace.kind !== "ok") return next("/lead-management?allocation=unavailable");
    const lead = workspace.value.leads.find((item) => item.lead_id === leadId);
    if (!lead || lead.lead_status !== status) return next("/lead-management?allocation=stale");
    const reps = workspace.value.reps;
    if (json) return Response.json({ message, field, reps }, { status: 422 });
    return correctionForm(form, lead.client_display_name, reps, message, field, result === "rep-unavailable");
  }

  if (!leadId || !isLeadId(leadId) || !isLeadStatus(status)) {
    return invalid("Reload Lead Management before submitting this assignment.");
  }
  if (!repId || !isRepId(repId)) return invalid("Assign to an active rep.", "rep_id");
  if (!note?.trim() || note.length > 500 || note.includes("\0")) {
    return invalid("Enter a handover note of 500 characters or fewer.", "handover_note");
  }
  const deadline = parseSydneyDeadline(date, offset);
  if (deadline === undefined) {
    if (!date || (!parseSydneyDeadline(date, "+10:00") && !parseSydneyDeadline(date, "+11:00"))) {
      return invalid("Enter a valid Sydney date and time or clear the contact deadline.", "contact_due");
    }
    return invalid("Choose the Sydney time zone in effect at the deadline.", "sydney_offset");
  }
  if ((accessExpiry(session.token) ?? 0) <= Date.now()) return next("/?session=expired");

  const result = await assignLead(session.token, {
    p_lead_id: leadId,
    p_expected_status: status,
    p_rep_id: repId,
    p_handover_note: note.trim(),
    p_contact_deadline: deadline,
  });
  if (result === "denied") return next("/?session=expired");
  if (result === "invalid") return invalid("Check the rep, handover note and Sydney contact deadline.");
  if (result === "rep-unavailable") {
    return invalid("This rep is no longer available. Select an active rep.", "rep_id", result);
  }
  const retainSelection = result !== "assigned" && result !== "stale";
  return next(`/lead-management?allocation=${result}${retainSelection ? selected : ""}`);
}
