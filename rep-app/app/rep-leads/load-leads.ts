import { notFound, redirect } from "next/navigation";
import { salesSession } from "../../lib/session";
import { accessExpiry, isLeadId, readAllocationNotices, readAssignedLeads } from "../../lib/supabase";

export async function loadLeads(id?: string) {
  const session = await salesSession();
  if (session.kind === "missing") redirect("/");
  if (session.kind === "expired") redirect("/?session=expired");
  if (session.kind === "ok" && session.role === "allocator") notFound();
  if (id !== undefined && !isLeadId(id)) notFound();
  if (session.kind !== "ok") return { ...session, name: undefined, role: undefined };

  const result = await readAssignedLeads(session.token, id);
  if (result.kind === "denied" || (accessExpiry(session.token) ?? 0) <= Date.now()) redirect("/?session=expired");
  if (result.kind !== "ok") return { kind: "unavailable", name: session.name, role: session.role, canSignOut: true } as const;
  const notices = result.value.length
    ? await readAllocationNotices(session.token, id)
    : { kind: "ok", value: [] } as const;
  if (notices.kind === "denied" || (accessExpiry(session.token) ?? 0) <= Date.now()) redirect("/?session=expired");
  return { kind: "ok", name: session.name, role: session.role, canSignOut: true, leads: result.value, notices } as const;
}
