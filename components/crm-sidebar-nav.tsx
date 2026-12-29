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

type NavItem = {
  id: string;
  key?: CrmNavPage;
  href?: string;
  label: string;
  status?: "planned" | "on-hold";
};

type NavGroup = {
  label: string;
  items: NavItem[];
};

const managementItems: NavGroup[] = [
  {
    label: "1 · CENTRAL VIEW",
    items: [
      { id: "m-dashboard", key: "management", href: "/management-dashboard", label: "Dashboard" },
      { id: "m-notifications", key: "rep-notifications", href: "/rep-notifications?view=management", label: "System Notifications" },
    ],
  },
  {
    label: "2 · SALES MATRIX",
    items: [
      { id: "m-client", key: "client-profile", href: "/client-profile?view=management", label: "Client Profile" },
      { id: "m-lead-form", key: "lead-creation", href: "/lead-creation", label: "Lead Form" },
      { id: "m-yeg-leads", key: "lead-management", href: "/lead-management", label: "YEG Lead Management" },
      { id: "m-rep-leads", key: "rep-leads", href: "/rep-leads", label: "Rep Lead View" },
      { id: "m-proposal-templates", key: "proposal-templates", href: "/proposal-templates?view=management", label: "Proposal Templates" },
      { id: "m-deals", key: "deals", href: "/deals?view=management", label: "Deal Management" },
      { id: "m-lead-reactivation", key: "reactivation", href: "/reactivation", label: "Reactivation" },
      { id: "m-submission", key: "sales-submission", href: "/sales-submission", label: "Sales Submission" },
      { id: "m-client-log", key: "activity", href: "/client-activity", label: "Client Activity Log" },
    ],
  },
  {
    label: "3 · PRICE MATRIX",
    items: [
      { id: "m-price-match", key: "price-match", href: "/price-match", label: "Price Match Calculator" },
      { id: "m-quote-easy", key: "quick-price", href: "/quick-price", label: "Quote Custom — Easy" },
      { id: "m-stc", key: "stc-calculator", href: "/stc-calculator", label: "STC Calculator" },
      { id: "m-prc", key: "prc-calculator", href: "/prc-calculator", label: "PRC Calculator" },
      { id: "m-vendor", key: "finance-calculator", href: "/finance-calculator", label: "Vendor Calculators" },
      { id: "m-savings", label: "Savings Calculator", status: "planned" },
    ],
  },
  {
    label: "4 · CONTROL MATRIX",
    items: [
      { id: "m-approvals", key: "approvals", href: "/approvals", label: "Approval Centre" },
      { id: "m-access", key: "my-access", href: "/my-access?role=Manager", label: "My Access" },
      { id: "m-users", key: "access-control", href: "/access-control", label: "Users & Access" },
      { id: "m-reports", key: "audit-reports", href: "/audit-reports", label: "Reports Centre" },
      { id: "m-comms", key: "commissions", href: "/commissions", label: "Comms Management" },
      { id: "m-my-comms", key: "commissions", href: "/rep-commissions", label: "My Comms & Rules" },
    ],
  },
  {
    label: "5 · KNOWLEDGE MATRIX",
    items: [
      { id: "m-documents", label: "Company & Product Documents", status: "planned" },
      { id: "m-training", key: "rep-tools", href: "/rep-tools", label: "Training & Assessments" },
      { id: "m-database", key: "rep-database", href: "/rep-database", label: "Product Database" },
      { id: "m-templates", label: "Design · Email · SMS Templates", status: "planned" },
      { id: "m-ai-training", label: "AI Agent Training", status: "planned" },
    ],
  },
];

const repItems: NavGroup[] = [
  {
    label: "1 · CENTRAL VIEW",
    items: [
      { id: "r-dashboard", key: "rep", href: "/rep-dashboard", label: "Dashboard" },
    ],
  },
  {
    label: "2 · SALES MATRIX",
    items: [
      { id: "r-client", key: "client-profile", href: "/client-profile", label: "Client Profile" },
      { id: "r-lead-form", key: "lead-creation", href: "/lead-creation?mode=rep", label: "Lead Form" },
      { id: "r-leads", key: "rep-leads", href: "/rep-leads", label: "Lead Management" },
      { id: "r-deals", key: "deals", href: "/deals", label: "Deal Management" },
      { id: "r-site-assessment", key: "site-assessment", href: "/deals?workspace=assessment", label: "Site Assessment" },
      { id: "r-submission", key: "sales-submission", href: "/sales-submission", label: "Sale Submission" },
    ],
  },
  {
    label: "3 · PRICE MATRIX",
    items: [
      { id: "r-price-list", label: "Price List", status: "on-hold" },
      { id: "r-price-match", key: "price-match", href: "/price-match", label: "Match Price" },
      { id: "r-calculators", key: "quick-price", href: "/quick-price", label: "Calculators" },
    ],
  },
  {
    label: "4 · CONTROL MATRIX",
    items: [
      { id: "r-approvals", key: "approvals", href: "/rep-dashboard?workspace=notifications&section=approvals", label: "My Approval Requests" },
      { id: "r-activity", key: "activity", href: "/client-activity?view=rep", label: "Activity Log" },
      { id: "r-system-log", key: "system-log", href: "/client-activity?view=rep&activity=system", label: "System Log" },
      { id: "r-inbox", key: "rep-inbox", href: "/rep-notifications", label: "Notifications" },
      { id: "r-access", key: "my-access", href: "/my-access?role=Sales%20Rep", label: "My Access" },
    ],
  },
  {
    label: "5 · KNOWLEDGE MATRIX",
    items: [
      { id: "r-documents", label: "Documents", status: "planned" },
      { id: "r-training", label: "Training", status: "planned" },
      { id: "r-database", key: "rep-database", href: "/rep-database", label: "Product Database" },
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
  const navIcon = <span className="crm-nav-rectangle" aria-hidden="true" />;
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
      <Link href="/management-dashboard" className={`crm-nav-pinned ${view === "management" ? "crm-nav-pinned-active" : ""}`}><span aria-hidden="true">{navIcon}</span>Management View</Link>
      <Link href={withPreviewRep("/rep-dashboard", previewRep)} className={`crm-nav-pinned ${view === "rep" ? "crm-nav-pinned-active" : ""}`}><span aria-hidden="true">{navIcon}</span>Rep View</Link>
      {items.map((group) => {
        return <details className="crm-nav-section" name={`crm-sidebar-${view}`} open={group.items.some((item) => Boolean(itemClass(item)))} key={`${view}-${group.label}`}>
          <summary className="crm-nav-group"><span>{navIcon}{group.label}</span><b aria-hidden="true">⌄</b></summary>
          <div className="crm-nav-links">
            {group.items.map((item) => item.href && item.key ? (
              <Link href={itemHref(item, item.href)} className={`crm-nav-subitem ${itemClass(item) ?? ""}`} aria-current={itemClass(item) ? "page" : undefined} key={`${view}-${item.id}`}>
                <span aria-hidden="true">{navIcon}</span><em>{item.label}</em>
              </Link>
            ) : (
              <span className={`crm-nav-static crm-nav-${item.status ?? "planned"}`} key={`${view}-${item.id}`}>
                <i aria-hidden="true">{navIcon}</i><em>{item.label}</em><b>{item.status === "on-hold" ? "ON HOLD" : "PLANNED"}</b>
              </span>
            ))}
          </div>
        </details>;
      })}
    </nav>
  );
}
