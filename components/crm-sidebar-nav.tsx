"use client";

import { useId, useState } from "react";
import Link from "@/components/review-link";

export type CrmNavPage =
  | "management"
  | "rep"
  | "lead-management"
  | "rep-leads"
  | "lead-creation"
  | "client-profile"
  | "sales-submission"
  | "deals"
  | "site-assessment"
  | "reactivation"
  | "proposal-templates"
  | "activity"
  | "system-log"
  | "rep-inbox"
  | "pricing"
  | "price-match"
  | "finance-calculator"
  | "quick-price"
  | "stc-calculator"
  | "prc-calculator"
  | "commissions"
  | "inventory"
  | "extras-addons"
  | "contractors"
  | "gp-protection"
  | "audit-reports"
  | "approvals"
  | "rep-notes"
  | "rep-notifications"
  | "rep-tools"
  | "rep-database"
  | "access-control"
  | "my-access";

type CrmSidebarNavProps = {
  active: CrmNavPage;
  activeClass?: string;
  previewRep?: string;
  view: "management" | "rep";
};

const symbols = {
  dashboard: <><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="11" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="18" width="7" height="3" rx="1"/></>,
  reports: <><path d="M5 3h10l4 4v14H5zM14 3v5h5M8 17v-4M12 17v-6M16 17v-3"/></>,
  activity: <><path d="M4 5h16M4 12h16M4 19h16"/><circle cx="8" cy="5" r="2" fill="currentColor"/><circle cx="15" cy="12" r="2" fill="currentColor"/><circle cx="10" cy="19" r="2" fill="currentColor"/></>,
  sales: <><path d="M3.5 4.5h7.9a2 2 0 0 1 1.4.6l7.1 7.1a2 2 0 0 1 0 2.8l-5.4 5.4a2 2 0 0 1-2.8 0l-7.6-7.6a2 2 0 0 1-.6-1.4z"/><circle cx="8" cy="9" r="1.25"/></>,
  approvals: <><path d="M12 3 20 6v5c0 4.4-3 7.6-8 10-5-2.4-8-5.6-8-10V6l8-3Z"/><path d="m8.5 12 2.3 2.3 4.7-4.7"/></>,
  document: <><path d="M14 3H5v18h14V8l-5-5Z"/><path d="M14 3v5h5M8 12h8M8 16h6"/></>,
  completion: <><rect x="4" y="4" width="16" height="17" rx="2"/><path d="M9 3h6v4H9zM8 14l3 3 5-6"/></>,
  payment: <><rect x="3" y="5" width="18" height="15" rx="2"/><path d="M3 10h18M7 15h4M16 15h1"/></>,
  people: <><circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2M16 5a3 3 0 0 1 0 6m1 3c3 0 4 2 4 5"/></>,
  bell: <path d="M4 17h16l-2-4v-3a6 6 0 0 0-12 0v3zM10 20a2 2 0 0 0 4 0"/>,
  book: <path d="M12 6c-3-2-6-2-10-1v14c4-1 7-1 10 1 3-2 6-2 10-1V5c-4-1-7-1-10 1zm0 0v14"/>,
  calculator: <><rect x="5" y="2" width="14" height="20" rx="2"/><path d="M8 7h8M8 12h2m4 0h2m-8 5h2m4 0h2"/></>,
  reactivate: <path d="M4 10a8 8 0 1 1 1 8M4 4v6h6"/>,
  database: <><ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 4 16 4 16 0V5M4 12c0 4 16 4 16 0"/></>,
  briefcase: <><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M8 7V4h8v3M2 12q10 5 20 0"/></>,
};

function NavIcon({ name }: { name: keyof typeof symbols }) {
  return <svg className="crm-nav-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">{symbols[name]}</svg>;
}

type NavItem = {
  icon: keyof typeof symbols;
  id: string;
  key?: CrmNavPage;
  href?: string;
  label: string;
  status?: "planned" | "on-hold";
};

type NavGroup = {
  icon: keyof typeof symbols;
  label: string;
  items: NavItem[];
};

const managementItems: NavGroup[] = [
  {
    label: "1 · CENTRAL VIEW",
    icon: "dashboard",
    items: [
      { id: "m-dashboard", icon: "dashboard", key: "management", href: "/management-dashboard", label: "Dashboard" },
      { id: "m-notifications", icon: "bell", key: "rep-notifications", href: "/rep-notifications?view=management", label: "System Notifications" },
    ],
  },
  {
    label: "2 · SALES MATRIX",
    icon: "briefcase",
    items: [
      { id: "m-client", icon: "people", key: "client-profile", href: "/client-profile?view=management", label: "Client Profile" },
      { id: "m-lead-form", icon: "document", key: "lead-creation", href: "/lead-creation", label: "Lead Form" },
      { id: "m-yeg-leads", icon: "people", key: "lead-management", href: "/lead-management", label: "YEG Lead Management" },
      { id: "m-rep-leads", icon: "people", key: "rep-leads", href: "/rep-leads", label: "Rep Lead View" },
      { id: "m-proposal-templates", icon: "document", key: "proposal-templates", href: "/proposal-templates?view=management", label: "Proposal Templates" },
      { id: "m-deals", icon: "briefcase", key: "deals", href: "/deals?view=management", label: "Deal Management" },
      { id: "m-lead-reactivation", icon: "reactivate", key: "reactivation", href: "/reactivation", label: "Reactivation" },
      { id: "m-submission", icon: "completion", key: "sales-submission", href: "/sales-submission?view=management", label: "Sales Submission" },
      { id: "m-client-log", icon: "activity", key: "activity", href: "/client-activity", label: "Client Activity Log" },
    ],
  },
  {
    label: "3 · PRICE MATRIX",
    icon: "sales",
    items: [
      { id: "m-price-match", icon: "sales", key: "price-match", href: "/price-match", label: "Price Match Calculator" },
      { id: "m-quote-easy", icon: "calculator", key: "quick-price", href: "/quick-price", label: "Quote Custom — Easy" },
      { id: "m-stc", icon: "calculator", key: "stc-calculator", href: "/stc-calculator", label: "STC Calculator" },
      { id: "m-prc", icon: "calculator", key: "prc-calculator", href: "/prc-calculator", label: "PRC Calculator" },
      { id: "m-vendor", icon: "calculator", key: "finance-calculator", href: "/finance-calculator", label: "Vendor Calculators" },
      { id: "m-savings", icon: "calculator", label: "Savings Calculator", status: "planned" },
    ],
  },
  {
    label: "4 · CONTROL MATRIX",
    icon: "approvals",
    items: [
      { id: "m-approvals", icon: "approvals", key: "approvals", href: "/approvals", label: "Approval Centre" },
      { id: "m-access", icon: "approvals", key: "my-access", href: "/my-access?role=Manager", label: "My Access" },
      { id: "m-users", icon: "people", key: "access-control", href: "/access-control", label: "Users & Access" },
      { id: "m-reports", icon: "reports", key: "audit-reports", href: "/audit-reports", label: "Reports Centre" },
      { id: "m-comms", icon: "payment", key: "commissions", href: "/commissions", label: "Comms Management" },
      { id: "m-my-comms", icon: "payment", key: "commissions", href: "/rep-commissions", label: "My Comms & Rules" },
    ],
  },
  {
    label: "5 · KNOWLEDGE MATRIX",
    icon: "book",
    items: [
      { id: "m-documents", icon: "document", label: "Company & Product Documents", status: "planned" },
      { id: "m-training", icon: "book", key: "rep-tools", href: "/rep-tools", label: "Training & Assessments" },
      { id: "m-database", icon: "database", key: "rep-database", href: "/rep-database", label: "Product Database" },
      { id: "m-templates", icon: "document", label: "Design · Email · SMS Templates", status: "planned" },
      { id: "m-ai-training", icon: "book", label: "AI Agent Training", status: "planned" },
    ],
  },
];

const repItems: NavGroup[] = [
  {
    label: "1 · CENTRAL VIEW",
    icon: "dashboard",
    items: [
      { id: "r-dashboard", icon: "dashboard", key: "rep", href: "/rep-dashboard", label: "Dashboard" },
    ],
  },
  {
    label: "2 · SALES MATRIX",
    icon: "briefcase",
    items: [
      { id: "r-client", icon: "people", key: "client-profile", href: "/client-profile", label: "Client Profile" },
      { id: "r-lead-form", icon: "document", key: "lead-creation", href: "/lead-creation?mode=rep", label: "Lead Form" },
      { id: "r-leads", icon: "people", key: "rep-leads", href: "/rep-leads", label: "Lead Management" },
      { id: "r-deals", icon: "briefcase", key: "deals", href: "/deals", label: "Deal Management" },
      { id: "r-site-assessment", icon: "completion", key: "site-assessment", href: "/deals?workspace=assessment", label: "Site Assessment" },
      { id: "r-submission", icon: "completion", key: "sales-submission", href: "/sales-submission", label: "Sales Submission" },
    ],
  },
  {
    label: "3 · PRICE MATRIX",
    icon: "sales",
    items: [
      { id: "r-price-list", icon: "sales", label: "Price List", status: "on-hold" },
      { id: "r-price-match", icon: "sales", key: "price-match", href: "/price-match", label: "Match Price" },
      { id: "r-calculators", icon: "calculator", key: "quick-price", href: "/quick-price", label: "Calculators" },
    ],
  },
  {
    label: "4 · CONTROL MATRIX",
    icon: "approvals",
    items: [
      { id: "r-approvals", icon: "approvals", key: "approvals", href: "/rep-dashboard?workspace=notifications&section=approvals", label: "My Approval Requests" },
      { id: "r-activity", icon: "activity", key: "activity", href: "/client-activity?view=rep", label: "Activity Log" },
      { id: "r-system-log", icon: "activity", key: "system-log", href: "/client-activity?view=rep&activity=system", label: "System Log" },
      { id: "r-inbox", icon: "bell", key: "rep-inbox", href: "/rep-notifications", label: "Notifications" },
      { id: "r-access", icon: "approvals", key: "my-access", href: "/my-access?role=Sales%20Rep", label: "My Access" },
    ],
  },
  {
    label: "5 · KNOWLEDGE MATRIX",
    icon: "book",
    items: [
      { id: "r-documents", icon: "document", label: "Documents", status: "planned" },
      { id: "r-training", icon: "book", label: "Training", status: "planned" },
      { id: "r-database", icon: "database", key: "rep-database", href: "/rep-database", label: "Product Database" },
    ],
  },
];

function withPreviewRep(href: string, rep?: string) {
  if (!rep) return href;
  const [path, fragment] = href.split("#");
  return `${path}${path.includes("?") ? "&" : "?"}rep=${encodeURIComponent(rep)}${fragment ? "#" + fragment : ""}`;
}

export function CrmSidebarNav({ active, activeClass = "active", view, previewRep }: CrmSidebarNavProps) {
  const items = view === "management" ? managementItems : repItems;
  const menuId = useId();
  const [menuOpen, setMenuOpen] = useState(false);
  const calculatorActive = active === "stc-calculator" || active === "prc-calculator" || active === "finance-calculator";
  const classFor = (key: CrmNavPage) => key === active || (key === "finance-calculator" && calculatorActive) ? activeClass : undefined;
  const itemClass = (item: NavItem) => {
    if (item.key === "rep" && ["rep-notes", "rep-notifications", "commissions"].includes(active)) return activeClass;
    if (item.key === "quick-price" && view === "rep" && calculatorActive) return activeClass;
    return item.key ? classFor(item.key) : undefined;
  };

  const itemHref = (item: NavItem, href: string) =>
    ["rep", "deals", "site-assessment", "lead-creation", "rep-leads", "approvals", "client-profile", "sales-submission", "activity", "system-log", "rep-inbox"].includes(item.key ?? "")
      ? withPreviewRep(href, view === "rep" ? previewRep : undefined)
      : href;

  return (
    <nav className={`crm-view-${view}`} aria-label={`${view === "management" ? "Management" : "Rep"} CRM navigation`}>
      <button type="button" className="crm-menu-toggle" aria-expanded={menuOpen} aria-controls={menuId} onClick={() => setMenuOpen(!menuOpen)}>Menu <span aria-hidden="true">☰</span></button>
      <div id={menuId} className="crm-menu-items" data-open={menuOpen}>
        <Link href="/management-dashboard" className={`crm-nav-pinned ${view === "management" ? "crm-nav-pinned-active" : ""}`}><span aria-hidden="true"><NavIcon name="dashboard" /></span>Management View</Link>
        <Link href={withPreviewRep("/rep-dashboard", previewRep)} className={`crm-nav-pinned ${view === "rep" ? "crm-nav-pinned-active" : ""}`}><span aria-hidden="true"><NavIcon name="people" /></span>Rep View</Link>
        {items.map((group) => {
          return <details className="crm-nav-section" open={group.items.some((item) => Boolean(itemClass(item)))} key={`${view}-${group.label}`}>
            <summary className="crm-nav-group"><span><NavIcon name={group.icon} />{group.label}</span><b aria-hidden="true">⌄</b></summary>
            <div className="crm-nav-links">
              {group.items.map((item) => item.href && item.key ? (
                <Link href={itemHref(item, item.href)} className={`crm-nav-subitem ${itemClass(item) ?? ""}`} aria-current={itemClass(item) ? "page" : undefined} key={`${view}-${item.id}`}>
                  <span aria-hidden="true"><NavIcon name={item.icon} /></span><em>{item.label}</em>
                </Link>
              ) : (
                <span className={`crm-nav-static crm-nav-${item.status ?? "planned"}`} key={`${view}-${item.id}`}>
                  <i aria-hidden="true"><NavIcon name={item.icon} /></i><em>{item.label}</em><b>{item.status === "on-hold" ? "ON HOLD" : "PLANNED"}</b>
                </span>
              ))}
            </div>
          </details>;
        })}
      </div>
    </nav>
  );
}
