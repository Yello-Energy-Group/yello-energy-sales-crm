import { notFound } from "next/navigation";
import { formatSydneyTime } from "../../../lib/sydney-time";
import { LeadStatus, SalesShell } from "../../sales-shell";
import { loadLeads } from "../load-leads";

export default async function LeadDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const result = await loadLeads(id);
  if (result.kind === "ok" && !result.leads.length) notFound();
  const lead = result.kind === "ok" ? result.leads[0] : undefined;
  const notice = result.kind === "ok" && result.notices.kind === "ok" ? result.notices.value[0] : undefined;

  return (
    <SalesShell name={result.name} canSignOut={result.canSignOut}>
      <a className="back-link" href="/rep-leads"><span aria-hidden="true">←</span> Back to Lead Management</a>
      <header data-crm-hero className="crm-workspace-hero workspace-heading">
        <div><h1>{lead ? lead.client_display_name : "Lead details"}</h1>{lead && <p>{lead.lead_id}</p>}</div>
      </header>
      {notice && <p className="notice success">Assigned to you on{" "}
        <time dateTime={notice.assigned_at}>{formatSydneyTime(notice.assigned_at)}</time>.</p>}
      {result.kind === "ok" && result.notices.kind === "unavailable" &&
        <p className="notice" role="alert">Assignment details are temporarily unavailable.</p>}
      {lead ? (
        <section className="detail-card" aria-labelledby="lead-information">
          <h2 id="lead-information">Lead information</h2>
          <dl>
            <div><dt>Lead Status</dt><dd><LeadStatus status={lead.lead_status} /></dd></div>
            <div><dt>Next Action</dt><dd>{lead.next_action}</dd></div>
            {notice?.contact_deadline &&
              <div><dt>Contact deadline</dt><dd><time dateTime={notice.contact_deadline}>
                {formatSydneyTime(notice.contact_deadline)}
              </time></dd></div>}
          </dl>
        </section>
      ) : <div className="empty"><p role="alert">Lead details are temporarily unavailable.</p><a href={`/rep-leads/${id}`}>Try again</a></div>}
    </SalesShell>
  );
}
