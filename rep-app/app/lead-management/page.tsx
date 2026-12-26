import { CrmScrollArea } from "../../../components/crm-scroll-area";
import { notFound, redirect } from "next/navigation";
import { salesSession } from "../../lib/session";
import { accessExpiry, isLeadId, readAllocationWorkspace } from "../../lib/supabase";
import { LeadStatus, SalesShell } from "../sales-shell";
import { AllocationForm } from "./allocation-form";

export const dynamic = "force-dynamic";

const feedback = {
  assigned: "Lead assigned to the selected rep.",
  stale: "This lead changed or has already been assigned. Review the current queue before trying again.",
  "rep-unavailable": "This rep is no longer available. Select an active rep.",
  invalid: "Check the rep, handover note and Sydney contact deadline before assigning.",
  unavailable: "The assignment could not be confirmed. Review the queue before trying again.",
};

export default async function LeadManagementPage({
  searchParams,
}: {
  searchParams: Promise<{ lead?: string | string[]; allocation?: string | string[] }>;
}) {
  const session = await salesSession();
  if (session.kind === "missing") redirect("/");
  if (session.kind === "expired") redirect("/?session=expired");
  if (session.kind === "ok" && session.role !== "allocator") notFound();

  const result = session.kind === "ok" ? await readAllocationWorkspace(session.token) : session;
  if (result.kind === "denied" ||
      (session.kind === "ok" && (accessExpiry(session.token) ?? 0) <= Date.now())) redirect("/?session=expired");

  const { lead: leadId, allocation } = await searchParams;
  const workspace = result.kind === "ok" ? result.value : undefined;
  const selected = typeof leadId === "string" && isLeadId(leadId)
    ? workspace?.leads.find((lead) => lead.lead_id === leadId) : undefined;
  const message = typeof allocation === "string" && Object.hasOwn(feedback, allocation)
    ? feedback[allocation as keyof typeof feedback] : undefined;
  const canSignOut = session.kind === "ok" || session.canSignOut;

  return (
    <SalesShell role="allocator" name={session.kind === "ok" ? session.name : undefined} canSignOut={canSignOut}>
      <header data-crm-hero className="crm-workspace-hero workspace-heading">
        <div><h1>Lead Management</h1><p>Unassigned leads</p></div>
        {workspace && <div className="lead-count"><strong>{workspace.leads.length}</strong><span>Unassigned leads</span></div>}
      </header>
      {message && <p className={allocation === "assigned" ? "notice success" : "notice"}
        role={allocation === "assigned" ? "status" : "alert"}>{message}</p>}
      {!workspace ? (
        <div className="empty"><p role="alert">Lead Management is temporarily unavailable.</p><a href="/lead-management">Try again</a></div>
      ) : (
        <>
          {workspace.leads.length ? (
            <CrmScrollArea className="register" role="region" aria-label="Unassigned leads register">
              <table className="crm-front-register">
                <thead><tr><th scope="col">Client Name</th><th scope="col">Lead Status</th><th scope="col">Next Action</th><th scope="col"><span className="visually-hidden">Allocate lead</span></th></tr></thead>
                <tbody>
                  {workspace.leads.map((lead) => (
                    <tr key={lead.lead_id}>
                      <th scope="row" className="client"><strong>{lead.client_display_name}</strong><span>{lead.lead_id}</span></th>
                      <td><LeadStatus status={lead.lead_status} /></td>
                      <td>{lead.next_action}</td>
                      <td><a className="button view-lead" href={`/lead-management?lead=${lead.lead_id}#assignment`}
                        aria-label={`Allocate lead for ${lead.client_display_name}`}>Allocate lead</a></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CrmScrollArea>
          ) : <p className="empty">There are no unassigned leads.</p>}
          {leadId && !selected && !message && <p className="notice" role="alert">This lead is no longer available to allocate.</p>}
          {selected && (
            <section className="detail-card allocation-card" id="assignment" aria-labelledby="assignment-heading">
              <h2 id="assignment-heading">Assign to a rep</h2>
              <p className="assignment-client"><strong>{selected.client_display_name}</strong> · {selected.lead_id}</p>
              {workspace.reps.length ? (
                <AllocationForm lead={{ lead_id: selected.lead_id, lead_status: selected.lead_status }} reps={workspace.reps} />
              ) : <p>No active reps are available.</p>}
            </section>
          )}
        </>
      )}
    </SalesShell>
  );
}
