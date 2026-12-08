"use client";

import Image from "next/image";
import Link from "@/components/review-link";
import { useEffect, useMemo, useState } from "react";
import { CrmSidebarNav } from "@/components/crm-sidebar-nav";
import { useReviewAdmission } from "@/lib/hosting/browser-admission";
import { AccessRole, boardAccess, permissionRules, roles } from "@/lib/access-control-data";
import "./my-access.css";

const identity: Record<AccessRole, { name: string; initials: string; scope: string; approver: string }> = {
  Administrator: { name: "Vick Negi", initials: "VK", scope: "All Company Records", approver: "Administrator" },
  Manager: { name: "Management User", initials: "MG", scope: "Permitted Company Records", approver: "Administrator" },
  "Sales Rep": { name: "Jack Khan", initials: "JK", scope: "Assigned Records Only", approver: "Management → Administrator" },
  Finance: { name: "Daniel Singh", initials: "DS", scope: "Financial Records Only", approver: "Management → Administrator" },
  Projects: { name: "Reginald Autar", initials: "RA", scope: "Approved Sales Only", approver: "Management → Administrator" },
  "IT Support": { name: "Unassigned Support User", initials: "IT", scope: "Ticket, Section & Expiry Only", approver: "Management → Administrator" },
};

function result(role: AccessRole, row: (typeof boardAccess)[number]) {
  if (row.conflict && row.views[role] === "No Access" && row.permissions[role] !== "No Access") return "Blocked";
  if (row.views[role] === "No Access" || row.permissions[role] === "No Access") return "No Access";
  return row.permissions[role];
}

export default function MyAccessPage() {
  const { open: admitSelection } = useReviewAdmission();
  const [role, setRole] = useState<AccessRole>("Sales Rep");
  const [query, setQuery] = useState("");
  useEffect(() => { const requested = new URLSearchParams(window.location.search).get("role") as AccessRole | null; if (requested && roles.includes(requested)) setRole(requested); }, []);
  const person = identity[role];
  const rows = useMemo(() => boardAccess.filter((row) => result(role, row) !== "No Access" && `${row.section} ${row.board}`.toLowerCase().includes(query.toLowerCase())), [query, role]);
  const restricted = boardAccess.length - rows.length;
  const view = role === "Sales Rep" ? "rep" : "management";

  return <main className="ma-app"><aside className="ma-sidebar"><div className="ma-logo"><Image src="/yello-energy-group-logo.jpg" alt="Yello Energy Group" width={529} height={139} priority /></div><CrmSidebarNav active="my-access" view={view} /></aside>
    <section className="ma-workspace"><header className="ma-top"><div><span>MY ACCOUNT</span><strong>Permissions & Access</strong></div><b>{person.initials}</b></header><div className="ma-content">
      <section className="ma-hero"><div><span>SIGNED-IN ACCESS</span><h1>Know What You Can See, Do And Request.</h1><p>This page explains access without exposing protected CRM logic, credentials or other users’ private records.</p></div><aside><b>{person.initials}</b><strong>{person.name}</strong><span>{role}</span></aside></section>
      <section className="ma-preview"><label><span>PROTOTYPE ROLE PREVIEW</span><select aria-label="PROTOTYPE ROLE PREVIEW" value={role} onChange={(event) => {
        const nextRole = event.target.value as AccessRole;
        void admitSelection(() => setRole(nextRole));
      }}>{roles.map((item) => <option key={item}>{item}</option>)}</select></label><p>Production automatically uses the signed-in user’s verified role. This selector is for review only.</p></section>
      <section className="ma-kpis"><article><span>CRM ROLE</span><strong>{role}</strong><small>{role === "Administrator" ? "Only role with Full Control" : "No system-configuration authority"}</small></article><article><span>RECORD SCOPE</span><strong>{person.scope}</strong><small>Enforced server-side in production</small></article><article><span>VISIBLE / WORKABLE BOARDS</span><strong>{rows.length}</strong><small>From the approved access register</small></article><article><span>RESTRICTED BOARDS</span><strong>{restricted}</strong><small>Hidden and blocked</small></article></section>
      <div className="ma-grid"><section className="ma-panel"><header><div><span>MY BOARD ACCESS</span><h2>Permitted Work Areas.</h2></div><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search my access" /></header><div className="ma-table"><div className="head"><span>SECTION</span><span>BOARD</span><span>VIEW</span><span>ACTION</span></div>{rows.map((row) => <article key={`${row.seq}-${row.board}`}><span>{row.section}</span><strong>{row.board}</strong><em>{row.views[role]}</em><b className={result(role, row) === "Blocked" ? "blocked" : ""}>{result(role, row)}</b></article>)}</div></section>
        <section className="ma-side"><article><span>REQUEST MORE ACCESS</span><h2>Use The Controlled Route.</h2><ol><li>Tell Management what business work is blocked.</li><li>Management confirms the need and exact board.</li><li>The Administrator grants the smallest access required.</li><li>The decision is written to the access audit.</li></ol><Link href="/access-control">Open access request →</Link></article><article><span>WHO CAN CHANGE ACCESS?</span><h2>Administrator Only.</h2><p>{person.approver}</p><small>Managers may endorse a request but cannot change permissions, CRM structure, logic, workflows, integrations or automations.</small></article><article><span>CORE RULE</span><p>{permissionRules[role === "IT Support" ? 4 : 2]}</p></article></section></div>
    </div></section>
  </main>;
}
