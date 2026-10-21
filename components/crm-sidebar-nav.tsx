import Link from "next/link";

export type CrmNavPage =
  | "management"
  | "rep"
  | "lead-management"
  | "rep-leads"
  | "lead-creation"
  | "client-profile"
  | "deals"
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
  | "rep-tools"
  | "rep-database";

type CrmSidebarNavProps = {
  active: CrmNavPage;
  activeClass?: string;
  view: "management" | "rep";
};

type NavItem = {
  key: CrmNavPage;
  href: string;
  icon: string;
  label: string;
};

type NavGroup = {
  label: string;
  items: NavItem[];
};

const managementItems: NavGroup[] = [
  {
    label: "CLIENTS & SALES",
    items: [
      { key: "lead-management", href: "/lead-management", icon: "●", label: "Lead Management" },
      { key: "lead-creation", href: "/lead-creation", icon: "+", label: "Create Lead" },
      { key: "client-profile", href: "/client-profile", icon: "◆", label: "Client Profile" },
      { key: "deals", href: "/deals?view=management", icon: "◇", label: "Deals" },
      { key: "activity", href: "/client-activity", icon: "≡", label: "Activity Log" },
    ],
  },
  {
    label: "PRICING & CALCULATORS",
    items: [
      { key: "pricing", href: "/", icon: "◎", label: "Pricing" },
      { key: "quick-price", href: "/quick-price", icon: "+", label: "Quick Price Calc" },
      { key: "price-match", href: "/price-match", icon: "≈", label: "Price Match" },
      { key: "finance-calculator", href: "/stc-calculator", icon: "∑", label: "Calculators" },
    ],
  },
  {
    label: "DIRECT COST",
    items: [
      { key: "inventory", href: "/inventory", icon: "▦", label: "Inventory & Add-ons" },
      { key: "contractors", href: "/contractors", icon: "⚒", label: "Labour Cost" },
      { key: "commissions", href: "/commissions", icon: "%", label: "Comms" },
      { key: "gp-protection", href: "/gp-protection", icon: "◇", label: "GP Protection" },
    ],
  },
  {
    label: "MANAGEMENT",
    items: [
      { key: "approvals", href: "/approvals", icon: "✓", label: "Approvals" },
      { key: "audit-reports", href: "/audit-reports", icon: "▤", label: "Audit & Reports" },
      { key: "rep-tools", href: "/rep-tools", icon: "↗", label: "Rep Tools" },
    ],
  },
];

const repItems: NavGroup[] = [
  {
    label: "MY CLIENTS",
    items: [
      { key: "rep-leads", href: "/rep-leads", icon: "●", label: "My Leads" },
      { key: "lead-creation", href: "/lead-creation?mode=rep", icon: "+", label: "Create Own Lead" },
      { key: "client-profile", href: "/client-profile", icon: "◆", label: "Client Profile" },
      { key: "deals", href: "/deals", icon: "◇", label: "My Deals" },
    ],
  },
  {
    label: "SELLING TOOLS",
    items: [
      { key: "pricing", href: "/", icon: "◎", label: "Pricing" },
      { key: "quick-price", href: "/quick-price", icon: "+", label: "Quick Price Calc" },
      { key: "price-match", href: "/price-match", icon: "≈", label: "Price Match" },
      { key: "finance-calculator", href: "/stc-calculator", icon: "∑", label: "Calculators" },
    ],
  },
  {
    label: "MY RESOURCES",
    items: [
      { key: "rep-database", href: "/rep-database", icon: "▦", label: "Database" },
      { key: "commissions", href: "/rep-commissions", icon: "%", label: "My Comms" },
      { key: "approvals", href: "/approvals", icon: "✓", label: "Approvals" },
      { key: "rep-tools", href: "/rep-tools", icon: "↗", label: "Rep Tools" },
    ],
  },
];

export function CrmSidebarNav({ active, activeClass = "active", view }: CrmSidebarNavProps) {
  const items = view === "management" ? managementItems : repItems;
  const calculatorActive = active === "stc-calculator" || active === "prc-calculator" || active === "finance-calculator";
  const classFor = (key: CrmNavPage) => key === active || (key === "finance-calculator" && calculatorActive) ? activeClass : undefined;

  return (
    <nav aria-label={`${view === "management" ? "Management" : "Rep"} CRM navigation`}>
      <span className="crm-nav-label">PINNED VIEWS</span>
      <Link href="/lead-management" className={`crm-nav-pinned ${view === "management" ? "crm-nav-pinned-active" : ""}`}><span>▣</span>Management View</Link>
      <Link href="/rep-leads" className={`crm-nav-pinned ${view === "rep" ? "crm-nav-pinned-active" : ""}`}><span>▶</span>Rep View</Link>
      {items.map((group) => (
        <details className="crm-nav-section" open={group.items.some((item) => Boolean(classFor(item.key)))} key={`${view}-${group.label}`}>
          <summary className="crm-nav-group"><span>{group.label}</span><b aria-hidden="true">⌄</b></summary>
          <div className="crm-nav-links">
            {group.items.map((item) => (
              <Link href={item.href} className={`crm-nav-subitem ${classFor(item.key) ?? ""}`} key={`${view}-${item.key}`}>
                <span>{item.icon}</span>{item.label}
              </Link>
            ))}
          </div>
        </details>
      ))}
    </nav>
  );
}
