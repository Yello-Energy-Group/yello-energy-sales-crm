import { randomUUID } from "node:crypto";
import { WorkForm } from "../../work-form";
import { activity } from "../../../lib/pipeline";
import { ActivityList } from "../../activity-list";
import { workspaceSession, pageNumber, type Params } from "../../../lib/sales-pages";
import { Pager } from "../../workspace";
import { notFound } from "next/navigation";
import { formatSydneyTime } from "../../../lib/sydney-time";
import { LeadStatus, SalesShell } from "../../sales-shell";
import { loadLeads } from "../load-leads";

export default async function LeadDetailPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams:Promise<Params> }) {
  const { id } = await params;
  const result = await loadLeads(id);
  if (result.kind === "ok" && !result.leads.length) notFound();
  const lead = result.kind === "ok" ? result.leads[0] : undefined;
  const page=pageNumber(await searchParams);
  const events=lead ? await activity(await workspaceSession(),id,page):null;
  const notice = result.kind === "ok" && result.notices.kind === "ok" ? result.notices.value[0] : undefined;

  return (
    <SalesShell role={result.role} name={result.name} canSignOut={result.canSignOut}>
      <a className="back-link" href="/rep-leads"><span aria-hidden="true">←</span> Back to Lead Management</a>
      <header className="workspace-heading">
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
          {lead.lead_status==="Qualified"?<p className="section-links"><a href={"/deals?id="+id}>Open deal</a></p>:
          <WorkForm key={lead.lead_status+lead.next_action} event={randomUUID()} mode="lead" screen="lead" id={id} current={lead.lead_status} expected={lead.lead_status} previous={lead.next_action}/>}
        </section>
      ) : <div className="empty"><p role="alert">Lead details are temporarily unavailable.</p><a href={`/rep-leads/${id}`}>Try again</a></div>}
      {lead && <><section className="detail-card"><h2>Record communication</h2><WorkForm key={events?.[0]?.created_at??"new"} event={randomUUID()} mode="contact" screen="lead" id={id}/></section>
      <section className="detail-card"><h2>Lead history</h2><ActivityList rows={events}/><Pager page={page} more={!!events&&events.length>25} path={"/rep-leads/"+id}/></section></>}
    </SalesShell>
  );
}
