"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { appOrigin, salesSession } from "./session";
import { callRpc, isRepId } from "./supabase";

export async function saveApproval(
  _state: string,
  form: FormData,
): Promise<string> {
  const origin = appOrigin(),
    h = await headers();
  if (
    !origin ||
    h.get("origin") !== origin.origin ||
    h.get("host") !== origin.host
  )
    return "Invalid form origin.";
  const session = await salesSession();
  if (session.kind === "expired") redirect("/?session=expired");
  if (session.kind === "missing") redirect("/");
  if (session.kind !== "ok") return "Your session is temporarily unavailable.";
  const id = form.get("id");
  if (typeof id !== "string" || !isRepId(id))
    return "Invalid record reference.";
  const field = (name: string) =>
    typeof form.get(name) === "string" ? String(form.get(name)).trim() : "";
  const action = field("action");
  let result;
  let path;
  if (action === "request-access" && session.role === "rep") {
    path = "/access-requests";
    result = await callRpc("yello_request_sales_access", session.token, {
      p_id: id,
      p_section: field("section"),
      p_access: field("level"),
      p_reason: field("reason"),
    });
  } else if (action === "confirm-access" && session.role === "director") {
    path = "/access-requests";
    result = await callRpc("yello_confirm_sales_access", session.token, {
      p_id: id,
    });
  } else if (action === "request-price" && session.role !== "allocator") {
    path = "/price-approvals";
    const amount = field("amount"),
      cents = Math.round(Number(amount) * 100);
    if (
      !/^\d{1,8}(\.\d{1,2})?$/.test(amount) ||
      cents < 1 ||
      cents > 2147483647
    )
      return "Enter a valid requested price.";
    result = await callRpc("yello_submit_price_request", session.token, {
      p_id: id,
      p_cents: cents,
      p_reason: field("reason"),
      p_evidence: field("details"),
    });
  } else if (
    (action === "Approved" || action === "Returned to Rep") &&
    session.role === "director"
  ) {
    path = "/price-approvals";
    result = await callRpc("yello_decide_price_request", session.token, {
      p_id: id,
      p_decision: action,
      p_note: field("details"),
    });
  } else return "You do not have permission to perform this action.";
  if (result.kind === "ok" && result.value === "saved")
    redirect(path + "?id=" + id);
  if (result.kind === "ok" && result.value === "locked")
    return "A request or decision is already saved. Reopen this record.";
  if (result.kind === "denied")
    return "You no longer have access to this action.";
  if (result.kind === "invalid")
    return "Check the required fields and try again.";
  return "The save could not be confirmed. Retry this form or reopen the record.";
}
