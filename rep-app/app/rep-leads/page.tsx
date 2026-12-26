import { CrmScrollArea } from "../../../components/crm-scroll-area";
import { LeadStatus, SalesShell } from "../sales-shell";
import { loadLeads } from "./load-leads";

export const dynamic = "force-dynamic";

export default async function RepLeadsPage() {
  const result = await loadLeads();
  const leads = result.kind === "ok" ? result.leads : undefined;
  const notices = result.kind === "ok" && result.notices.kind === "ok"
    ? new Set(result.notices.value.map((notice) => notice.lead_id)) : undefined;

  return (
    <SalesShell name={result.name} canSignOut={result.canSignOut}>
      <header data-crm-hero className="crm-workspace-hero workspace-heading">
        <div><h1>My Lead Management</h1><p>Leads assigned to you</p></div>
        {leads && <div className="lead-count"><strong>{leads.length}</strong><span>Assigned leads</span></div>}
      </header>
      {result.kind === "ok" && result.notices.kind === "unavailable" &&
        <p className="notice" role="alert">Assignment notices are temporarily unavailable.</p>}
      {leads?.length ? (
        <CrmScrollArea className="register" role="region" aria-label="Assigned leads register">
          <table className="crm-front-register">
            <thead><tr><th scope="col">Client Name</th><th scope="col">Lead Status</th><th scope="col">Next Action</th><th scope="col"><span className="visually-hidden">Open lead</span></th></tr></thead>
            <tbody>
              {leads.map((lead) => (
                <tr key={lead.lead_id}>
                  <th scope="row" className="client">
                    <strong>{lead.client_display_name}</strong><span>{lead.lead_id}</span>
                    {notices?.has(lead.lead_id) && <span className="assignment-marker">Assigned to you</span>}
                  </th>
                  <td><LeadStatus status={lead.lead_status} /></td>
                  <td>{lead.next_action}</td>
                  <td><a className="button view-lead" href={`/rep-leads/${lead.lead_id}`} aria-label={`View lead for ${lead.client_display_name}`}>View Lead</a></td>
                </tr>
              ))}
            </tbody>
          </table>
        </CrmScrollArea>
      ) : leads ? <p className="empty">You have no assigned leads.</p> : (
        <div className="empty"><p role="alert">Assigned leads are temporarily unavailable.</p><a href="/rep-leads">Try again</a></div>
      )}
    </SalesShell>
  );
}
