import "server-only";
import { notFound, redirect } from "next/navigation";
import { salesSession } from "./session";
import { callRpc } from "./supabase";

export async function workspaceSession() {
  const session = await salesSession();
  if (session.kind === "missing") redirect("/");
  if (session.kind === "expired") redirect("/?session=expired");
  if (session.kind === "ok" && session.role === "allocator") notFound();
  return session;
}

export type Params = Record<string, string | string[] | undefined>;
export function textParam(params: Params, key: string) {
  const value = params[key];
  if (
    value !== undefined &&
    (typeof value !== "string" || !value || value.length > 150)
  )
    notFound();
  return value;
}
export function pageNumber(params: Params) {
  const page = textParam(params, "page") ?? "1";
  if (!/^[1-9][0-9]{0,6}$/.test(page)) notFound();
  return Number(page);
}

export async function readRows<T>(
  session: Awaited<ReturnType<typeof workspaceSession>>,
  rpc:
    | "yello_sales_training" | "yello_sales_deals" | "yello_sales_activity" | "yello_sales_dashboard" | "yello_sales_commissions"
    | "yello_sales_documents"
    | "yello_completed_sales"
    | "yello_access_requests"
    | "yello_price_quotes",
  args: Record<string, string | number | null>,
  validate: (row: Record<string, unknown>) => boolean,
) {
  if (session.kind !== "ok") return null;
  const result = await callRpc(rpc, session.token, args);
  if (result.kind === "denied") redirect("/?session=expired");
  if (
    result.kind !== "ok" ||
    !Array.isArray(result.value) ||
    !result.value.every(
      (row) => row && typeof row === "object" && validate(row),
    )
  )
    return null;
  return result.value as T[];
}
export const aud = new Intl.NumberFormat("en-AU", {
  style: "currency",
  currency: "AUD",
});
