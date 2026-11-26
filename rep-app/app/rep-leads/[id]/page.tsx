import { notFound } from "next/navigation";
import { LeadStatus, SalesShell } from "../../sales-shell";
import { loadLeads } from "../load-leads";

export default async function LeadDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const result = await loadLeads(id);
  if (result.kind === "ok" && !result.leads.length) notFound();
  const lead = result.kind === "ok" ? result.leads[0] : undefined;

  return (
    <SalesShell name={result.name} canSignOut={result.canSignOut}>
      <a className="back-link" href="/rep-leads"><span aria-hidden="true">←</span> Back to Lead Management</a>
      <header className="workspace-heading">
        <div><h1>{lead ? lead.client_display_name : "Lead details"}</h1>{lead && <p>{lead.lead_id}</p>}</div>
      </header>
      {lead ? (
        <section className="detail-card" aria-labelledby="lead-information">
          <h2 id="lead-information">Lead information</h2>
          <dl>
            <div><dt>Lead Status</dt><dd><LeadStatus status={lead.lead_status} /></dd></div>
            <div><dt>Next Action</dt><dd>{lead.next_action}</dd></div>
          </dl>
        </section>
      ) : <div className="empty"><p role="alert">Lead details are temporarily unavailable.</p><a href={`/rep-leads/${id}`}>Try again</a></div>}
    </SalesShell>
  );
}
