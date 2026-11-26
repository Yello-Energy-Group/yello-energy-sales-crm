import { notFound, redirect } from "next/navigation";
import { salesSession } from "../../lib/session";
import { accessExpiry, isLeadId, readAllocationWorkspace } from "../../lib/supabase";
import { LeadStatus, SalesShell } from "../sales-shell";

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
      <header className="workspace-heading">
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
            <div className="register" tabIndex={0} role="region" aria-label="Unassigned leads register">
              <table>
                <thead><tr><th scope="col">Client</th><th scope="col">Lead Status</th><th scope="col">Next Action</th><th scope="col"><span className="visually-hidden">Allocate lead</span></th></tr></thead>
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
            </div>
          ) : <p className="empty">There are no unassigned leads.</p>}
          {leadId && !selected && !message && <p className="notice" role="alert">This lead is no longer available to allocate.</p>}
          {selected && (
            <section className="detail-card allocation-card" id="assignment" aria-labelledby="assignment-heading">
              <h2 id="assignment-heading">Assign to a rep</h2>
              <p className="assignment-client"><strong>{selected.client_display_name}</strong> · {selected.lead_id}</p>
              {workspace.reps.length ? (
                <form className="allocation-form" method="post" action="/api/lead-management/assign">
                  <input type="hidden" name="lead_id" value={selected.lead_id} />
                  <input type="hidden" name="expected_status" value={selected.lead_status} />
                  <label>Assign to
                    <select name="rep_id" defaultValue="" required>
                      <option value="">Select a rep</option>
                      {workspace.reps.map((rep) => <option key={rep.user_id} value={rep.user_id}>{rep.display_name}</option>)}
                    </select>
                  </label>
                  <label>Handover note<textarea name="handover_note" required maxLength={500} rows={4} /></label>
                  <fieldset>
                    <legend>Contact deadline (optional)</legend>
                    <div className="deadline-fields">
                      <label>Sydney date and time<input type="datetime-local" name="contact_due" /></label>
                      <label>Sydney time zone
                        <select name="sydney_offset" defaultValue="">
                          <option value="">Select an offset</option>
                          <option value="+10:00">AEST (UTC+10)</option>
                          <option value="+11:00">AEDT (UTC+11)</option>
                        </select>
                      </label>
                    </div>
                    <p>Choose the Sydney offset in effect at the deadline.</p>
                  </fieldset>
                  <button className="button primary" type="submit">Assign lead</button>
                </form>
              ) : <p>No active reps are available.</p>}
            </section>
          )}
        </>
      )}
    </SalesShell>
  );
}
