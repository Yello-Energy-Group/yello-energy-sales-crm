import { notFound, redirect } from "next/navigation";
import { repSession } from "../../lib/session";
import { accessExpiry, isLeadId, readAssignedLeads } from "../../lib/supabase";

export async function loadLeads(id?: string) {
  const session = await repSession();
  if (session.kind === "missing") redirect("/");
  if (session.kind === "expired") redirect("/?session=expired");
  if (id !== undefined && !isLeadId(id)) notFound();
  if (session.kind !== "ok") return { kind: "unavailable" } as const;

  const result = await readAssignedLeads(session.token, id);
  if (result.kind === "denied" || (accessExpiry(session.token) ?? 0) <= Date.now()) redirect("/?session=expired");
  if (result.kind !== "ok") return { kind: "unavailable", name: session.name } as const;
  return { kind: "ok", name: session.name, leads: result.value } as const;
}
