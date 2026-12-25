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
  | "sales-performance"
  | "reactivation"
  | "proposal-templates"
  | "activity"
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
  activeWorkspace?: string;
  view: "management" | "rep";
};

type NavItem = {
  id: string;
  key?: CrmNavPage;
  href?: string;
  workspace?: string;
  icon: string;
  label: string;
  status?: "inside" | "planned" | "on-hold";
};

type NavGroup = {
  label: string;
  items: NavItem[];
};

const managementItems: NavGroup[] = [
  {
    label: "2 · CLIENT PROFILE",
    items: [
      { id: "m-client", key: "client-profile", href: "/client-profile", icon: "◆", label: "Client Profile" },
      { id: "m-client-steps", icon: "└", label: "Client · Site · Grid · Product", status: "inside" },
      { id: "m-client-sale", icon: "└", label: "Price · Documents · Submit", status: "inside" },
      { id: "m-client-log", key: "activity", href: "/client-activity", icon: "≡", label: "Client Activity Log" },
    ],
  },
  {
    label: "3 · LEAD MANAGEMENT",
    items: [
      { id: "m-lead-form", key: "lead-creation", href: "/lead-creation", icon: "+", label: "Lead Form" },
      { id: "m-yeg-leads", key: "lead-management", href: "/lead-management", icon: "●", label: "YEG Lead Management" },
      { id: "m-lead-reactivation", key: "reactivation", href: "/reactivation", icon: "↻", label: "Reactivation" },
      { id: "m-rep-leads", key: "rep-leads", href: "/rep-leads", icon: "▶", label: "Rep Lead View" },
    ],
  },
  {
    label: "4 · DEAL MANAGEMENT",
    items: [
      { id: "m-proposal-templates", key: "proposal-templates", href: "/proposal-templates?view=management", icon: "▤", label: "Proposal Templates" },
      { id: "m-deals", key: "deals", href: "/deals?view=management", icon: "◇", label: "Deal Management" },
      { id: "m-deal-reactivation", key: "reactivation", href: "/reactivation", icon: "↻", label: "Reactivation" },
      { id: "m-deal-proposal", icon: "└", label: "Signals · Proposal · Email", status: "inside" },
    ],
  },
  {
    label: "6 · CALCULATORS",
    items: [
      { id: "m-price-match", key: "price-match", href: "/price-match", icon: "≈", label: "Price Match Calculator" },
      { id: "m-quote-easy", key: "quick-price", href: "/quick-price", icon: "+", label: "Quote Custom — Easy" },
      { id: "m-quote-hard", key: "quick-price", href: "/quick-price", icon: "◆", label: "Quote Custom — Hard" },
      { id: "m-stc", key: "stc-calculator", href: "/stc-calculator", icon: "S", label: "STC Calculator" },
      { id: "m-prc", key: "prc-calculator", href: "/prc-calculator", icon: "P", label: "PRC Calculator" },
      { id: "m-vendor", key: "finance-calculator", href: "/finance-calculator", icon: "$", label: "Vendor Calculators" },
      { id: "m-finance-criteria", key: "finance-calculator", href: "/finance-calculator", icon: "✓", label: "Finance Approval Criteria" },
      { id: "m-savings", icon: "↗", label: "Savings Calculator", status: "planned" },
    ],
  },
  {
    label: "7 · APPROVALS",
    items: [
      { id: "m-approvals", key: "approvals", href: "/approvals", icon: "✓", label: "Approval Centre" },
      { id: "m-approval-types", icon: "└", label: "Price · Product · Finance · Sale", status: "inside" },
    ],
  },
  {
    label: "8 · SALES SUBMISSION",
    items: [
      { id: "m-submission", key: "sales-submission", href: "/sales-submission", icon: "✓", label: "Sales Submission" },
      { id: "m-submission-checks", icon: "└", label: "Client to Document Checks", status: "inside" },
      { id: "m-submission-success", icon: "★", label: "Submission Success", status: "inside" },
    ],
  },
  {
    label: "9 · COMMUNICATION",
    items: [
      { id: "m-calendar", key: "rep-leads", href: "/rep-leads", icon: "▦", label: "Calendar" },
      { id: "m-comms-integrations", icon: "↗", label: "SMS · Phone · Gmail", status: "planned" },
      { id: "m-social-integrations", icon: "↗", label: "WhatsApp · Messenger · Zendesk", status: "planned" },
      { id: "m-notifications", key: "rep-notifications", href: "/rep-notifications?view=management", icon: "●", label: "System Notifications" },
    ],
  },
  {
    label: "10 · DOCUMENTS & TRAINING",
    items: [
      { id: "m-database", key: "rep-database", href: "/rep-database", icon: "▦", label: "Product Database" },
      { id: "m-documents", icon: "□", label: "Company & Product Documents", status: "planned" },
      { id: "m-templates", icon: "◇", label: "Design · Email · SMS Templates", status: "planned" },
      { id: "m-training", key: "rep-tools", href: "/rep-tools", icon: "↗", label: "Training & Assessments" },
      { id: "m-ai-training", icon: "AI", label: "AI Agent Training", status: "planned" },
    ],
  },
  {
    label: "11 · REPORTS",
    items: [
      { id: "m-reports", key: "audit-reports", href: "/audit-reports", icon: "▤", label: "Reports Centre" },
      { id: "m-report-types", icon: "└", label: "Sales · Leads · Deals · Reps", status: "inside" },
      { id: "m-report-control", icon: "└", label: "Comms · Compliance · Audit", status: "inside" },
    ],
  },
  {
    label: "12 · COMMS MANAGEMENT",
    items: [
      { id: "m-comms", key: "commissions", href: "/commissions", icon: "%", label: "Comms Management" },
      { id: "m-comms-steps", icon: "└", label: "Approval · Criteria · Approved", status: "inside" },
      { id: "m-my-comms", key: "commissions", href: "/rep-commissions", icon: "%", label: "My Comms & Rules" },
    ],
  },
  {
    label: "SYSTEM CONTROL",
    items: [
      { id: "m-users", key: "access-control", href: "/access-control", icon: "♙", label: "Users & Access" },
      { id: "m-access", key: "my-access", href: "/my-access?role=Manager", icon: "◉", label: "My Access" },
    ],
  },
];

const repItems: NavGroup[] = [
  {
    label: "1 · DASHBOARD",
    items: [
      { id: "r-tasks", key: "rep", href: "/rep-dashboard?workspace=tasks", workspace: "tasks", icon: "✓", label: "My Tasks" },
      { id: "r-notes", key: "rep-notes", href: "/rep-dashboard?workspace=notes", workspace: "notes", icon: "▤", label: "Notes" },
      { id: "r-notifications", key: "rep-notifications", href: "/rep-dashboard?workspace=notifications", workspace: "notifications", icon: "●", label: "Notifications" },
      { id: "r-calendar", key: "rep", href: "/rep-dashboard?workspace=calendar", workspace: "calendar", icon: "▦", label: "Calendar" },
      { id: "r-comms", key: "commissions", href: "/rep-dashboard?workspace=comms", workspace: "comms", icon: "%", label: "Comms" },
    ],
  },
  {
    label: "2 · SALES MATRIX",
    items: [
      { id: "r-client", key: "client-profile", href: "/client-profile", icon: "◆", label: "Client Profile" },
      { id: "r-lead-form", key: "lead-creation", href: "/lead-creation?mode=rep", icon: "+", label: "Lead Form" },
      { id: "r-leads", key: "rep-leads", href: "/rep-leads", icon: "●", label: "Prospect Source" },
      { id: "r-deals", key: "deals", href: "/deals", icon: "◇", label: "Deal Source" },
      { id: "r-site-assessment", key: "site-assessment", href: "/deals?workspace=assessment", icon: "▦", label: "Site Assessment" },
      { id: "r-submission", key: "sales-submission", href: "/sales-submission", icon: "✓", label: "Sale Submission" },
      { id: "r-proposal-templates", key: "proposal-templates", href: "/proposal-templates", icon: "▤", label: "Proposal Templates" },
    ],
  },
  {
    label: "3 · PRICE MATRIX",
    items: [
      { id: "r-price-list", icon: "◎", label: "Price List", status: "on-hold" },
      { id: "r-price-match", key: "price-match", href: "/price-match", icon: "≈", label: "Match Price" },
      { id: "r-calculators", key: "quick-price", href: "/quick-price", icon: "∑", label: "Calculators" },
    ],
  },
  {
    label: "4 · CONTROL MATRIX",
    items: [
      { id: "r-approvals", key: "approvals", href: "/approvals", icon: "✓", label: "My Approval Requests" },
      { id: "r-access", key: "my-access", href: "/my-access?role=Sales%20Rep", icon: "◉", label: "My Access" },
      { id: "r-performance", key: "sales-performance", href: "/deals?workspace=performance#sales-performance", icon: "▤", label: "My Performance" },
    ],
  },
  {
    label: "5 · KNOWLEDGE MATRIX",
    items: [
      { id: "r-documents", icon: "□", label: "Documents", status: "planned" },
      { id: "r-training", icon: "↗", label: "Training", status: "planned" },
      { id: "r-database", key: "rep-database", href: "/rep-database", icon: "▦", label: "Product Database" },
    ],
  },
];

function withPreviewRep(href: string, rep?: string) {
  if (!rep) return href;
  const [path, fragment] = href.split("#");
  return `${path}${path.includes("?") ? "&" : "?"}rep=${encodeURIComponent(rep)}${fragment ? "#" + fragment : ""}`;
}

export function CrmSidebarNav({ active, activeClass = "active", view, previewRep, activeWorkspace = "tasks" }: CrmSidebarNavProps) {
  const items = view === "management" ? managementItems : repItems;
  const calculatorActive = active === "stc-calculator" || active === "prc-calculator" || active === "finance-calculator";
  const classFor = (key: CrmNavPage) => key === active || (key === "finance-calculator" && calculatorActive) ? activeClass : undefined;
  const itemClass = (item: NavItem) => {
    if (item.workspace && active === "rep") return item.workspace === activeWorkspace ? activeClass : undefined;
    if (item.key === "rep") return undefined;
    if (item.key === "quick-price" && view === "rep" && calculatorActive) return activeClass;
    return item.key ? classFor(item.key) : undefined;
  };

  const itemHref = (item: NavItem, href: string) =>
    item.workspace || ["deals", "site-assessment", "sales-performance"].includes(item.key ?? "")
      ? withPreviewRep(href, view === "rep" ? previewRep : undefined)
      : href;

  return (
    <nav className={`crm-view-${view}`} aria-label={`${view === "management" ? "Management" : "Rep"} CRM navigation`}>
      <span className="crm-nav-label">{view === "rep" ? "CENTRAL VIEW" : "1 · DASHBOARDS"}</span>
      <Link href="/management-dashboard" className={`crm-nav-pinned ${view === "management" ? "crm-nav-pinned-active" : ""}`}><span>▣</span>Management View</Link>
      <Link href={withPreviewRep("/rep-dashboard", previewRep)} className={`crm-nav-pinned ${view === "rep" ? "crm-nav-pinned-active" : ""}`}><span>▶</span>Rep View</Link>
      {items.map((group) => (
        <details className="crm-nav-section" open={group.items.some((item) => Boolean(itemClass(item)) || (active === "rep" && Boolean(item.workspace)))} key={`${view}-${group.label}`}>
          <summary className="crm-nav-group"><span>{group.label}</span><b aria-hidden="true">⌄</b></summary>
          <div className="crm-nav-links">
            {group.items.map((item) => item.href && item.key ? (
              <Link href={itemHref(item, item.href)} className={`crm-nav-subitem ${itemClass(item) ?? ""}`} key={`${view}-${item.id}`}>
                <span>{item.icon}</span><em>{item.label}</em>
              </Link>
            ) : (
              <span className={`crm-nav-static crm-nav-${item.status ?? "planned"}`} key={`${view}-${item.id}`}>
                <i>{item.icon}</i><em>{item.label}</em><b>{item.status === "inside" ? "IN PAGE" : item.status === "on-hold" ? "ON HOLD" : "PLANNED"}</b>
              </span>
            ))}
          </div>
        </details>
      ))}
    </nav>
  );
}
