"use client";

import Image from "next/image";
import Link from "@/components/review-link";
import { CrmSidebarNav } from "@/components/crm-sidebar-nav";
import { previewLeads } from "@/app/lead-management/page";
import { getLeadActionFlag } from "@/lib/leads/lead-management";
import "../management-dashboard/dashboard.css";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { previewRepName } from "@/lib/reactivation";
import { RepWorkspace } from "./rep-workspace";
const reviewNow = new Date("2026-10-17T12:00:00+11:00");
const acceptedSalesAwaitingSubmission = [{ id: "CID-001245", client: "Ava Morgan", message: "Client accepted the proposal. Submit the sale to complete your handover." }];

export default function RepDashboardPage() {
  return <Suspense><RepDashboard /></Suspense>;
}

function RepDashboard() {
  const params = useSearchParams();
  const query = params.toString();
  const signedInRep = previewRepName(params.get("rep"));
  const [selection, setSelection] = useState<{ query: string; workspace: string }>();
  const activeWorkspace = selection?.query === query ? selection.workspace : params.get("workspace") ?? "tasks";
  const leads = previewLeads.filter((lead) => lead.leadOwner === signedInRep);
  const attention = leads.map((lead) => ({ lead, flag: getLeadActionFlag(lead, reviewNow) })).filter((item) => item.flag.needsAction);
  const meetings = leads.filter((lead) => lead.bookDateTime).sort((a, b) => new Date(a.bookDateTime!).getTime() - new Date(b.bookDateTime!).getTime());

  return <main className="db-app db-rep"><aside className="db-sidebar"><div className="db-logo"><Image src="/yello-energy-group-logo.jpg" alt="Yello Energy Group" width={529} height={139} priority /></div><CrmSidebarNav active="rep" view="rep" previewRep={signedInRep} activeWorkspace={activeWorkspace} /></aside>
    <section className="db-workspace"><header className="db-topbar"><div><span>MY DASHBOARD</span><strong>Today’s Sales Workspace</strong></div><aside><Link href="/my-access?role=Sales%20Rep">My Access</Link><b>{signedInRep.slice(0, 1)}</b></aside></header>
      <div className="db-content"><section className="db-hero"><div><span>{signedInRep.toUpperCase()} · SALES</span><h1>Start With The Client Who Needs You Most.</h1><p>Your allocated records, next actions and meetings are kept together. Other reps’ work is not shown.</p></div><aside><b>{attention.length + (signedInRep === "Jack" ? acceptedSalesAwaitingSubmission.length : 0)}</b><span>NEED YOUR ACTION</span><Link href="/rep-leads">Open my leads →</Link></aside></section>
        <RepWorkspace key={signedInRep} rep={signedInRep} query={query} onWorkspaceChange={(workspace) => setSelection({ query, workspace })} />
        <section className="db-kpis"><article><span>MY LEADS</span><strong>{leads.length}</strong><small>Assigned to you</small></article><article><span>NEED ATTENTION</span><strong>{attention.length}</strong><small>Contact or evidence required</small></article><article><span>MEETINGS</span><strong>{meetings.length}</strong><small>Booked in this review set</small></article><article><span>APPROVED</span><strong>{leads.filter((lead) => lead.leadStatus === "Approved").length}</strong><small>Ready for client profile or deal</small></article></section>
        <section className="db-rep-workflow" aria-label="Rep approvals and sale submission tasks"><header><div><span>APPROVALS &amp; TASKS</span><h2>Finish What Is Waiting On You.</h2></div><Link href="/approvals">Open Approvals</Link></header><div><article className="approval"><b>◷</b><div><span>APPROVALS PENDING</span><strong>Management Decisions</strong><small>Requests stay here until approved or rejected.</small></div><Link href="/approvals">View pending →</Link></article><article className="complete"><b>✓</b><div><span>APPROVALS COMPLETED</span><strong>Decision History</strong><small>See completed approvals and the recorded outcome.</small></div><Link href="/approvals">View completed →</Link></article>{signedInRep === "Jack" && acceptedSalesAwaitingSubmission.map((sale) => <article className="submit" key={sale.id}><b>!</b><div><span>SALE ACCEPTED</span><strong>{sale.client}</strong><small>{sale.message}</small></div><Link href={`/sales-submission?leadId=${sale.id}`}>Submit your sale →</Link></article>)}</div></section>
        <div className="db-grid"><section className="db-panel"><header><div><span>NEXT ACTIONS</span><h2>Keep Every Client Moving.</h2></div><Link href="/rep-leads">Open workspace</Link></header><div className="db-queue">{leads.map((lead) => { const flag = getLeadActionFlag(lead, reviewNow); return <article key={lead.id}><i>{lead.clientName.split(" ").map((part) => part[0]).slice(0, 2).join("")}</i><div><strong>{lead.clientName}</strong><small>{lead.id} · {lead.leadStatus}</small></div><p>{flag.needsAction ? flag.reason : lead.nextAction}</p><Link href={`/client-profile?leadId=${lead.id}`}>Open →</Link></article>; })}</div></section>
          <section className="db-panel"><header><div><span>UPCOMING</span><h2>Meetings & Commitments.</h2></div><Link href="/rep-leads">Calendar</Link></header><div className="db-meetings">{meetings.length ? meetings.map((lead) => <article key={lead.id}><time>{new Intl.DateTimeFormat("en-AU", { day: "2-digit", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(lead.bookDateTime!))}</time><strong>{lead.clientName}</strong><small>{lead.contact} · {lead.nextAction}</small></article>) : <p>No booked meetings in the current review set.</p>}</div></section></div>
        <section className="db-shortcuts"><header><span>SELLING TOOLS</span><h2>Move Without Hunting Through The CRM.</h2></header><div><Link href="/lead-creation?mode=rep"><b>＋</b><strong>Create Lead</strong><small>Add a self-generated lead</small></Link><Link href={`/deals?rep=${encodeURIComponent(signedInRep)}`}><b>◇</b><strong>My Deals</strong><small>Assessment through submission</small></Link><Link href="/stc-calculator"><b>∑</b><strong>Calculators</strong><small>Certificates and finance tools</small></Link></div></section>
      </div>
    </section>
  </main>;
}
