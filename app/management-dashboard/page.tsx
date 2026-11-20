"use client";

import Image from "next/image";
import Link from "next/link";
import { leadPilotEnabled } from "@/lib/leads/pilot/mode";
import { LeadRegisterLink } from "@/components/lead-pilot/register-link";
import { CrmSidebarNav } from "@/components/crm-sidebar-nav";
import { previewLeads } from "@/lib/leads/preview-leads";
import { getLeadActionFlag } from "@/lib/leads/lead-management";
import "./dashboard.css";

const reviewNow = new Date("2026-10-17T12:00:00+11:00");

export default function ManagementDashboardPage() {
  const active = previewLeads.filter((lead) => !["Rejected"].includes(lead.leadStatus));
  const approved = previewLeads.filter((lead) => lead.leadStatus === "Approved");
  const attention = previewLeads.map((lead) => ({ lead, flag: getLeadActionFlag(lead, reviewNow) })).filter((item) => item.flag.needsAction);
  const reps = Array.from(new Set(previewLeads.map((lead) => lead.leadOwner))).map((name) => ({ name, count: previewLeads.filter((lead) => lead.leadOwner === name).length, approved: previewLeads.filter((lead) => lead.leadOwner === name && lead.leadStatus === "Approved").length }));

  return <main className="db-app db-management">
    <aside className="db-sidebar"><div className="db-logo"><Image src="/yello-energy-group-logo.jpg" alt="Yello Energy Group" width={529} height={139} priority /></div><CrmSidebarNav active="management" view="management" /></aside>
    <section className="db-workspace"><header className="db-topbar"><div><span>MANAGEMENT DASHBOARD</span><strong>Company Sales Control</strong></div><aside><Link href="/rep-dashboard">View as Rep</Link><b>VK</b></aside></header>
      <div className="db-content"><section className="db-hero"><div><span>GOOD MORNING, VICK</span><h1>See What Needs Attention Before It Slows The Team.</h1><p>This review uses the current CRM prototype records. Production totals will come from the controlled database after deployment.</p></div><aside><b>{attention.length}</b><span>NEED ATTENTION</span><LeadRegisterLink href="/lead-management">Open lead control →</LeadRegisterLink></aside></section>
        <section className="db-kpis"><article><span>ACTIVE LEADS</span><strong>{active.length}</strong><small>Current prototype register</small></article><article><span>APPROVED LEADS</span><strong>{approved.length}</strong><small>Ready for the next controlled step</small></article><article><span>REPS WITH RECORDS</span><strong>{reps.length}</strong><small>Across the current register</small></article><article><span>OPEN APPROVAL AREAS</span><strong>3</strong><small>Price · Finance · Submission</small></article></section>
        <div className="db-grid"><section className="db-panel"><header><div><span>MANAGEMENT QUEUE</span><h2>Work Requiring Follow-Up.</h2></div><LeadRegisterLink href="/lead-management">Open all leads</LeadRegisterLink></header><div className="db-queue">{attention.slice(0, 6).map(({ lead, flag }) => <article key={lead.id}><i>{lead.clientName.split(" ").map((part) => part[0]).slice(0, 2).join("")}</i><div><strong>{lead.clientName}</strong><small>{lead.id} · {lead.leadOwner} · {lead.leadStatus}</small></div><p>{flag.reason}</p><Link href={`/client-profile?leadId=${lead.id}`}>Review →</Link></article>)}</div></section>
          <section className="db-panel"><header><div><span>TEAM LOAD</span><h2>Records By Rep.</h2></div>{!leadPilotEnabled && <Link href="/rep-leads">Open Rep View</Link>}</header><div className="db-reps">{reps.slice(0, 8).map((rep) => <article key={rep.name}><i>{rep.name.slice(0, 2).toUpperCase()}</i><div><strong>{rep.name}</strong><small>{rep.count} records · {rep.approved} approved</small></div><span style={{ width: `${Math.min(100, rep.count * 24)}%` }} /></article>)}</div></section></div>
        <section className="db-shortcuts"><header><span>QUICK CONTROL</span><h2>Go Straight To The Decision.</h2></header><div><Link href="/approvals"><b>✓</b><strong>Approvals</strong><small>Price, finance and sale decisions</small></Link><Link href="/gp-protection"><b>◇</b><strong>GP Protection</strong><small>Protected pricing control</small></Link><Link href="/access-control"><b>♙</b><strong>Users & Access</strong><small>Accounts, roles and requests</small></Link><Link href="/audit-reports"><b>▤</b><strong>Audit & Reports</strong><small>Company review and traceability</small></Link></div></section>
      </div>
    </section>
  </main>;
}
