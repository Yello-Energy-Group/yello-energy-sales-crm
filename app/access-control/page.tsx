"use client";

import { CrmScrollArea } from "@/components/crm-scroll-area";
import Image from "next/image";
import { useReviewAdmission } from "@/lib/hosting/browser-admission";
import { useMemo, useState } from "react";
import { CrmSidebarNav } from "@/components/crm-sidebar-nav";
import { AccessRole, boardAccess, permissionRules, roles, sourceIssues, users } from "@/lib/access-control-data";
import "./access-control.css";

type Tab = "Overview" | "User Accounts" | "Role Views" | "Board Permissions" | "Access Requests" | "Rules & Audit";
type RequestState = { id: string; user: string; section: string; access: string; reason: string; ticket: string; expiry: string; status: "Awaiting Management" | "Awaiting Administrator" | "Granted" };

const tabs: Tab[] = ["Overview", "User Accounts", "Role Views", "Board Permissions", "Access Requests", "Rules & Audit"];
const requestSeed: RequestState[] = [
  { id: "AR-001", user: "Daniel Singh", section: "Finance Application Approval", access: "Approve / Manage", reason: "Review client finance outcomes", ticket: "—", expiry: "Ongoing role access", status: "Awaiting Administrator" },
  { id: "AR-002", user: "IT Support — unassigned", section: "Gmail Integration", access: "Temporary Work", reason: "Connection diagnosis", ticket: "SUP-104", expiry: "04 Nov 2026 · 18:00", status: "Awaiting Management" },
];

function effective(view: string, permission: string, conflict?: string) {
  if (conflict && view === "No Access" && permission !== "No Access") return "Blocked — Source Conflict";
  if (view === "No Access" || view === "Not Defined" || permission === "No Access" || permission === "Not Defined") return "No Access";
  if (permission === "Full Control") return "Full Control";
  return permission;
}

function initials(name: string) {
  return name.split(" ").filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
}

export default function AccessControlPage() {
  const { open: admitSelection, cancel: cancelSelection } = useReviewAdmission();
  const [tab, setTab] = useState<Tab>("Overview");
  const [role, setRole] = useState<AccessRole>("Administrator");
  const [query, setQuery] = useState("");
  const [accountRole, setAccountRole] = useState<"All" | AccessRole>("All");
  const [selectedUser, setSelectedUser] = useState(users[0].id);
  const [section, setSection] = useState("All Sections");
  const [requests, setRequests] = useState(requestSeed);
  const [showRequest, setShowRequest] = useState(false);
  const [requestForm, setRequestForm] = useState({ user: "", section: "", access: "View Only", reason: "", ticket: "", expiry: "" });

  const selected = users.find((user) => user.id === selectedUser) ?? users[0];
  const sections = useMemo(() => ["All Sections", ...Array.from(new Set(boardAccess.map((row) => row.section)))], []);
  const filteredUsers = users.filter((user) => (accountRole === "All" || user.role === accountRole) && `${user.name} ${user.email} ${user.position}`.toLowerCase().includes(query.toLowerCase()));
  const filteredBoards = boardAccess.filter((row) => section === "All Sections" || row.section === section);
  const conflictCount = boardAccess.filter((row) => row.conflict).length;
  const activeUsers = users.filter((user) => user.stage === "Active").length;

  function openTab(next: Tab) {
    if (next === tab) {
      cancelSelection();
      return;
    }
    void admitSelection(() => setTab(next));
  }

  function openRequest(user?: string) {
    void admitSelection(() => {
      if (user) setRequestForm((value) => ({ ...value, user }));
      setShowRequest(true);
    });
  }

  function reviewRole(next: AccessRole) {
    void admitSelection(() => setRole(next));
  }

  function reviewSection(next: string) {
    void admitSelection(() => setSection(next));
  }

  function submitRequest() {
    if (!requestForm.user || !requestForm.section || !requestForm.reason.trim()) return;
    setRequests((current) => [...current, { id: `AR-${String(current.length + 1).padStart(3, "0")}`, ...requestForm, ticket: requestForm.ticket || "—", expiry: requestForm.expiry || "No expiry supplied", status: "Awaiting Management" }]);
    setRequestForm({ user: "", section: "", access: "View Only", reason: "", ticket: "", expiry: "" });
    setShowRequest(false);
  }

  return (
    <main className="ac-app">
      <aside className="ac-sidebar">
        <div className="ac-logo"><Image src="/yello-energy-group-logo.jpg" alt="Yello Energy Group" width={529} height={139} priority /></div>
        <CrmSidebarNav active="access-control" view="management" />
      </aside>
      <section className="ac-workspace">
        <header className="ac-topbar"><div><span>ADMINISTRATION</span><strong>Users, Views & Permissions</strong></div><aside><span>Source: Aaina</span></aside></header>
        <div className="ac-content">
          <section data-crm-hero className="crm-workspace-hero ac-hero">
            <div><span>ACCESS CONTROL CENTRE</span><h1>One Place To Control Who Can See And Do What.</h1><p>Accounts, role views, board permissions and temporary support access stay separate, reviewable and auditable.</p></div>
            <aside><b>{activeUsers}</b><span>ACTIVE USERS</span><em>{sourceIssues.length} items need review</em></aside>
          </section>

          <nav className="ac-tabs" aria-label="Access control areas">{tabs.map((item) => <button key={item} className={tab === item ? "active" : ""} onClick={() => openTab(item)}>{item}{item === "Board Permissions" && conflictCount > 0 ? <b>{conflictCount}</b> : null}</button>)}</nav>

          {tab === "Overview" && <section className="ac-overview">
            <div className="ac-kpis"><article><span>ACTIVE ACCOUNTS</span><strong>{activeUsers}</strong><small>Sales CRM accounts</small></article><article><span>ROLES DEFINED</span><strong>{roles.length}</strong><small>One Full Control role</small></article><article><span>BOARDS MAPPED</span><strong>{boardAccess.length}</strong><small>View and work kept separate</small></article><article className="attention"><span>SOURCE ISSUES</span><strong>{sourceIssues.length}</strong><small>Blocked until resolved</small></article></div>
            <div className="ac-overview-grid">
              <section className="ac-panel"><header><div><span>GOVERNANCE</span><h2>Authority Stops At The Right Boundary.</h2></div><button onClick={() => openTab("Rules & Audit")}>View all rules</button></header><div className="ac-rule-stack">{permissionRules.slice(0, 4).map((rule, index) => <article key={rule}><b>{String(index + 1).padStart(2, "0")}</b><p>{rule}</p></article>)}</div></section>
              <section className="ac-panel ac-issues"><header><div><span>SOURCE REVIEW</span><h2>Resolve Before Deployment.</h2></div></header>{sourceIssues.map((issue) => <article key={issue.title}><b>{issue.severity}</b><div><strong>{issue.title}</strong><p>{issue.detail}</p></div></article>)}</section>
            </div>
            <section className="ac-process"><span>ACCESS REQUEST FLOW</span><div><article><b>1</b><strong>User Requests</strong><small>Reason and exact section</small></article><i>→</i><article><b>2</b><strong>Management Confirms</strong><small>Business need only</small></article><i>→</i><article><b>3</b><strong>Administrator Grants</strong><small>Least privilege and expiry</small></article><i>→</i><article><b>4</b><strong>Audit Records</strong><small>Who, what, when and why</small></article></div></section>
          </section>}

          {tab === "User Accounts" && <section className="ac-accounts">
            <div className="ac-toolbar"><label><span>SEARCH USER</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Name, email or position" /></label><label><span>CRM ROLE</span><select value={accountRole} onChange={(event) => setAccountRole(event.target.value as "All" | AccessRole)}><option>All</option>{roles.map((item) => <option key={item}>{item}</option>)}</select></label><button className="primary" onClick={() => openRequest()}>+ New Access Request</button></div>
            <div className="ac-account-layout">
              <section className="ac-user-list"><header><span>SALES CRM USERS</span><b>{filteredUsers.length} shown</b></header>{filteredUsers.map((user) => <button key={user.id} className={selectedUser === user.id ? "selected" : ""} onClick={() => void admitSelection(() => setSelectedUser(user.id))}><span><strong>{user.name}</strong><small>{user.position} · {user.email}</small></span><em className={user.stage === "Active" ? "active" : "pending"}>{user.stage}</em></button>)}</section>
              <section className="ac-user-card"><header><div><span>{selected.id}</span><h2>{selected.name}</h2><p>{selected.position}</p></div><em>{selected.stage}</em></header><div className="ac-user-fields"><article><span>CRM ROLE</span><strong>{selected.role}</strong></article><article><span>RECORD SCOPE</span><strong>{selected.scope}</strong></article><article><span>EMAIL</span><strong>{selected.email}</strong></article><article><span>REPORTS TO</span><strong>{selected.reportsTo}</strong></article><article><span>DEPARTMENT</span><strong>{selected.department}</strong></article><article><span>ENGAGEMENT</span><strong>{selected.employment}</strong></article><article><span>MFA</span><strong>{selected.mfa}</strong></article><article><span>BOARD</span><strong>Sales CRM</strong></article></div><aside><b>SECURITY NOTE</b><p>Account changes remain prototypes until Supabase Auth, database role checks and audit persistence are connected. Interface visibility alone is not permission enforcement.</p></aside><div className="ac-card-actions"><button disabled>Edit Account</button><button onClick={() => openRequest(selected.name)}>Request Access Change</button></div></section>
            </div>
          </section>}

          {tab === "Role Views" && <section className="ac-role-views">
            <div className="ac-role-strip">{roles.map((item) => <button key={item} className={role === item ? "active" : ""} onClick={() => reviewRole(item)}><span>{item === "Administrator" ? "A" : item === "Sales Rep" ? "SR" : item.slice(0, 2).toUpperCase()}</span><strong>{item}</strong><small>{users.filter((user) => user.role === item).length} accounts</small></button>)}</div>
            <section className="ac-role-summary"><header><div><span>{role.toUpperCase()} VIEW</span><h2>{role === "Administrator" ? "Full Control" : role === "IT Support" ? "No Standing Access" : "Work Inside The CRM — Never Change Its Logic"}</h2><p>{role === "Administrator" ? "May manage users, permissions, structure and controlled system settings." : role === "Sales Rep" ? "Sees assigned clients, leads, deals, approved prices and selling tools only." : role === "Finance" ? "Sees permitted financial records and finance approvals only." : role === "Projects" ? "Sees approved sales, site inspection evidence and relevant client history only." : role === "Manager" ? "May monitor, coach, approve and manage permitted company records." : "Access is temporary, ticket-scoped and expires automatically."}</p></div><b>{boardAccess.filter((row) => row.views[role] !== "No Access" && row.views[role] !== "Not Defined").length} visible boards</b></header><div className="ac-visible-grid">{sections.slice(1).map((item) => { const rows = boardAccess.filter((row) => row.section === item && row.views[role] !== "No Access" && row.views[role] !== "Not Defined"); return rows.length ? <article key={item}><span>{item}</span><strong>{rows.length} boards</strong><p>{rows.slice(0, 4).map((row) => row.board).join(" · ")}{rows.length > 4 ? " · …" : ""}</p></article> : null; })}</div></section>
          </section>}

          {tab === "Board Permissions" && <section className="ac-permissions">
            <div className="ac-toolbar"><label><span>SECTION</span><select aria-label="SECTION" value={section} onChange={(event) => reviewSection(event.target.value)}>{sections.map((item) => <option key={item}>{item}</option>)}</select></label><label><span>ROLE TO REVIEW</span><select aria-label="ROLE TO REVIEW" value={role} onChange={(event) => reviewRole(event.target.value as AccessRole)}>{roles.map((item) => <option key={item}>{item}</option>)}</select></label><aside><b>{filteredBoards.length}</b><span>boards shown</span></aside></div>
            <CrmScrollArea className="ac-table-wrap" aria-label="Access control register"><table className="crm-front-register"><thead><tr><th>Seq</th><th>Section</th><th>Board / Page</th><th>View</th><th>Work Permission</th><th>Effective Access</th><th>Record Scope / Note</th></tr></thead><tbody>{filteredBoards.map((row) => { const result = effective(row.views[role], row.permissions[role], row.conflict); return <tr key={`${row.seq}-${row.board}`} className={row.conflict ? "conflict" : ""}><td>{row.seq}</td><td>{row.section}</td><td><strong>{row.board}</strong>{row.conflict && <small>{row.conflict}</small>}</td><td><span className={`access ${row.views[role].replaceAll(" ", "-").toLowerCase()}`}>{row.views[role]}</span></td><td><span className={`access ${row.permissions[role].replaceAll(" ", "-").replaceAll("/", "-").toLowerCase()}`}>{row.permissions[role]}</span></td><td><b className={result.startsWith("Blocked") ? "blocked" : result === "No Access" ? "denied" : "allowed"}>{result}</b></td><td>{row.scope}</td></tr>; })}</tbody></table></CrmScrollArea>
          </section>}

          {tab === "Access Requests" && <section className="ac-requests">
            <div className="ac-section-head"><div><span>CONTROLLED REQUESTS</span><h2>Business Need First. Administrator Decision Last.</h2><p>No request changes access until the Administrator grants it.</p></div><button onClick={() => openRequest()}>+ New Access Request</button></div>
            <div className="ac-request-list"><header><span>REQUEST</span><span>USER & SECTION</span><span>ACCESS / REASON</span><span>TICKET & EXPIRY</span><span>STATUS</span></header>{requests.map((request) => <article key={request.id}><b>{request.id}</b><div><strong>{request.user}</strong><small>{request.section}</small></div><div><strong>{request.access}</strong><small>{request.reason}</small></div><div><strong>{request.ticket}</strong><small>{request.expiry}</small></div><em>{request.status}</em></article>)}</div>
            <aside className="ac-support-rule"><b>IT SUPPORT RULE</b><span>Temporary Support must name the approved section, support ticket, purpose and expiry. Access is removed when the ticket closes or the expiry is reached—whichever happens first.</span></aside>
          </section>}

          {tab === "Rules & Audit" && <section className="ac-rules-audit">
            <section className="ac-panel"><header><div><span>APPROVED RULES</span><h2>What Every Access Decision Must Follow.</h2></div></header><div className="ac-rule-stack">{permissionRules.map((rule, index) => <article key={rule}><b>{String(index + 1).padStart(2, "0")}</b><p>{rule}</p></article>)}</div></section>
            <section className="ac-panel"><header><div><span>ACCESS AUDIT</span><h2>Latest Changes First.</h2></div><em>Prototype entries</em></header><div className="ac-audit"><article><time>02 Nov 2026 · 09:42</time><strong>Aaina access source reconciled</strong><p>System · Users, role views and board permissions imported for prototype review.</p></article><article><time>24 Oct 2026 · 18:15</time><strong>Full Control restricted</strong><p>Vick · Administrator confirmed as the only role with system configuration authority.</p></article><article><time>24 Oct 2026 · 18:04</time><strong>Temporary support rule approved</strong><p>Vick · Ticket, exact section, purpose and expiry required.</p></article></div></section>
          </section>}
        </div>
      </section>

      {showRequest && <div className="ac-modal" role="dialog" aria-modal="true" aria-label="New access request"><section><header><div><span>NEW ACCESS REQUEST</span><h2>Request The Smallest Access Needed.</h2></div><button onClick={() => setShowRequest(false)}>×</button></header><div className="ac-form"><label><span>USER</span><select aria-label="USER" value={requestForm.user} onChange={(event) => setRequestForm({ ...requestForm, user: event.target.value })}><option value="">Select user</option>{users.map((user) => <option key={user.id}>{user.name}</option>)}<option>IT Support — unassigned</option></select></label><label><span>BOARD / SECTION</span><select value={requestForm.section} onChange={(event) => setRequestForm({ ...requestForm, section: event.target.value })}><option value="">Select exact area</option>{boardAccess.map((row) => <option key={`${row.seq}-${row.board}`}>{row.board}</option>)}</select></label><label><span>ACCESS REQUIRED</span><select value={requestForm.access} onChange={(event) => setRequestForm({ ...requestForm, access: event.target.value })}><option>View Only</option><option>Work</option><option>Approve / Manage</option><option>Temporary Work</option></select></label><label><span>SUPPORT TICKET (IF IT SUPPORT)</span><input value={requestForm.ticket} onChange={(event) => setRequestForm({ ...requestForm, ticket: event.target.value })} placeholder="e.g. SUP-105" /></label><label className="wide"><span>BUSINESS REASON</span><textarea value={requestForm.reason} onChange={(event) => setRequestForm({ ...requestForm, reason: event.target.value })} placeholder="Why is this access required?" /></label><label className="wide"><span>EXPIRY (REQUIRED FOR TEMPORARY ACCESS)</span><input type="datetime-local" value={requestForm.expiry} onChange={(event) => setRequestForm({ ...requestForm, expiry: event.target.value })} /></label></div><footer><button onClick={() => setShowRequest(false)}>Cancel</button><button className="primary" onClick={submitRequest}>Send To Management</button></footer></section></div>}
    </main>
  );
}
