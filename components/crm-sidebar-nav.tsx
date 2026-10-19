import Link from "next/link";

export type CrmNavPage =
  | "management"
  | "rep"
  | "lead-management"
  | "rep-leads"
  | "lead-creation"
  | "client-profile"
  | "activity"
  | "pricing"
  | "commissions"
  | "inventory"
  | "extras-addons"
  | "contractors"
  | "audit-reports"
  | "approvals"
  | "rep-tools";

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

const managementItems: NavItem[] = [
  { key: "lead-management", href: "/lead-management", icon: "●", label: "Lead Management" },
  { key: "lead-creation", href: "/lead-creation", icon: "+", label: "Create Lead" },
  { key: "client-profile", href: "/client-profile", icon: "◆", label: "Client Profile" },
  { key: "activity", href: "/client-activity", icon: "≡", label: "Activity Log" },
  { key: "pricing", href: "/", icon: "◎", label: "Pricing" },
  { key: "commissions", href: "/commissions", icon: "%", label: "Comms" },
  { key: "inventory", href: "/inventory", icon: "▦", label: "Inventory Costs" },
  { key: "contractors", href: "/contractors", icon: "⚒", label: "Contractors & Electricians" },
  { key: "audit-reports", href: "/audit-reports", icon: "▤", label: "Audit & Reports" },
  { key: "approvals", href: "/approvals", icon: "✓", label: "Approvals" },
  { key: "rep-tools", href: "/rep-tools", icon: "↗", label: "Rep Tools" },
];

const repItems: NavItem[] = [
  { key: "rep-leads", href: "/rep-leads", icon: "●", label: "My Leads" },
  { key: "lead-creation", href: "/lead-creation?mode=rep", icon: "+", label: "Create Own Lead" },
  { key: "client-profile", href: "/client-profile", icon: "◆", label: "Client Profile" },
  { key: "pricing", href: "/", icon: "◎", label: "Pricing" },
  { key: "commissions", href: "/rep-commissions", icon: "%", label: "My Comms" },
  { key: "approvals", href: "/approvals", icon: "✓", label: "Approvals" },
  { key: "rep-tools", href: "/rep-tools", icon: "↗", label: "Rep Tools" },
];

export function CrmSidebarNav({ active, activeClass = "active", view }: CrmSidebarNavProps) {
  const items = view === "management" ? managementItems : repItems;
  const classFor = (key: CrmNavPage) => key === active ? activeClass : undefined;

  return (
    <nav aria-label={`${view === "management" ? "Management" : "Rep"} CRM navigation`}>
      <span className="crm-nav-label">PINNED VIEWS</span>
      <Link href="/lead-management" className={`crm-nav-pinned ${view === "management" ? "crm-nav-pinned-active" : ""}`}><span>▣</span>Management View</Link>
      <Link href="/rep-leads" className={`crm-nav-pinned ${view === "rep" ? "crm-nav-pinned-active" : ""}`}><span>▶</span>Rep View</Link>
      <span className="crm-nav-label">{view === "management" ? "MANAGEMENT WORKSPACE" : "REP WORKSPACE"}</span>
      {items.map((item) => (
        <Link href={item.href} className={classFor(item.key)} key={`${view}-${item.key}`}>
          <span>{item.icon}</span>{item.label}
        </Link>
      ))}
    </nav>
  );
}
