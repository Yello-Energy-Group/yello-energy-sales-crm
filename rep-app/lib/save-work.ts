"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { appOrigin } from "./session";
import { workspaceSession } from "./sales-pages";
import { callRpc, isLeadId, isRepId } from "./supabase";

export async function saveWork(
  _error: string,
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
  const session = await workspaceSession();
  if (session.kind !== "ok") return "Sign in again to save your changes.";
  const field = (name: string) => String(form.get(name) ?? "");
  const id = field("lead"),
    event = field("event"),
    action = field("action");
  if (
    !isLeadId(id) ||
    !isRepId(event) ||
    !["lead", "deal", "contact"].includes(action)
  )
    return "Invalid work item.";
  const result = await callRpc("yello_save_sales_work", session.token, {
    p_lead: id,
    p_event: event,
    p_action: action,
    p_kind: field("kind"),
    p_detail: field("detail"),
    p_expected: field("expected"),
    p_previous: field("previous"),
  });
  if (result.kind === "denied")
    return "You no longer have access to update this client.";
  if (result.kind === "invalid")
    return "Check the status and the text you entered.";
  if (result.kind !== "ok")
    return "Save could not be confirmed. Retry the same entry.";
  if (result.value === "stale")
    return "This record has changed. Reload it before saving.";
  if (result.value !== "saved") return "Save could not be confirmed.";
  revalidatePath("/deals");
  revalidatePath("/rep-leads");
  revalidatePath("/communications");
  revalidatePath("/dashboard");
  redirect(
    action === "deal" ||
      field("screen") === "deal" ||
      (action === "lead" && field("kind") === "Qualified")
      ? "/deals?id=" + id
      : "/rep-leads/" + id,
  );
}
