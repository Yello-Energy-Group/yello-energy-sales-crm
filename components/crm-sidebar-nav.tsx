"use client";

import { useEffect, useState } from "react";
import { hostedReview } from "@/lib/hosting/profile";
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
  restricted?: boolean;
  view: "management" | "rep";
};

type NavItem = {
  id: string;
  key?: CrmNavPage;
  href?: string;
  icon: string;
  label: string;
  status?: "inside" | "planned";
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
      { id: "m-deals", key: "deals", href: "/deals?view=management", icon: "◇", label: "YEG Deal Management" },
      { id: "m-deal-reactivation", key: "reactivation", href: "/reactivation", icon: "↻", label: "Reactivation" },
      { id: "m-deal-flow", icon: "└", label: "Deal Board · Follow-ups", status: "inside" },
      { id: "m-deal-proposal", icon: "└", label: "Signals · Proposal · Email", status: "inside" },
      { id: "m-proposal-templates", key: "proposal-templates", href: "/proposal-templates?view=management", icon: "▤", label: "Proposal Templates" },
    ],
  },
  {
    label: "5 · PRICING & GP",
    items: [
      { id: "m-pricing", key: "pricing", href: "/", icon: "◎", label: "Price Sheet" },
      { id: "m-gp", key: "gp-protection", href: "/gp-protection", icon: "◇", label: "GP Protection" },
      { id: "m-inventory", key: "inventory", href: "/inventory", icon: "▦", label: "Inventory" },
      { id: "m-addons", key: "extras-addons", href: "/extras-addons", icon: "+", label: "Extras & Add-ons" },
      { id: "m-labour", key: "contractors", href: "/contractors", icon: "⚒", label: "Contractors & Technicians" },
      { id: "m-stc-prc", key: "stc-calculator", href: "/gp-protection", icon: "∑", label: "STC / PRC Rules" },
      { id: "m-cabinet", icon: "□", label: "Cabinet Rules", status: "inside" },
      { id: "m-price-logs", icon: "≡", label: "Pricing Activity Logs", status: "inside" },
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
    label: "2 · CLIENT PROFILE",
    items: [
      { id: "r-client", key: "client-profile", href: "/client-profile", icon: "◆", label: "Client Profile" },
    ],
  },
  {
    label: "3 · LEAD MANAGEMENT",
    items: [
      { id: "r-lead-form", key: "lead-creation", href: "/lead-creation?mode=rep", icon: "+", label: "Lead Form" },
      { id: "r-leads", key: "rep-leads", href: "/rep-leads", icon: "●", label: "My Lead Management" },
    ],
  },
  {
    label: "4 · DEAL MANAGEMENT",
    items: [
      { id: "r-deals", key: "deals", href: "/deals", icon: "◇", label: "My Deal Management" },
      { id: "r-deal-steps", icon: "└", label: "Board · Follow-ups · Proposals", status: "inside" },
      { id: "r-proposal-templates", key: "proposal-templates", href: "/proposal-templates", icon: "▤", label: "Proposal Templates" },
    ],
  },
  {
    label: "5 · PRICING",
    items: [
      { id: "r-pricing", key: "pricing", href: "/", icon: "◎", label: "Approved Price Sheet" },
      { id: "r-pricing-rule", icon: "i", label: "No Cost or GP Visibility", status: "inside" },
    ],
  },
  {
    label: "6 · CALCULATORS",
    items: [
      { id: "r-price-match", key: "price-match", href: "/price-match", icon: "≈", label: "Price Match" },
      { id: "r-quote", key: "quick-price", href: "/quick-price", icon: "+", label: "Custom Quote Calculators" },
      { id: "r-stc", key: "stc-calculator", href: "/stc-calculator", icon: "S", label: "STC Calculator" },
      { id: "r-prc", key: "prc-calculator", href: "/prc-calculator", icon: "P", label: "PRC Calculator" },
      { id: "r-finance", key: "finance-calculator", href: "/finance-calculator", icon: "$", label: "Vendor Finance" },
    ],
  },
  {
    label: "7 · APPROVALS",
    items: [
      { id: "r-approvals", key: "approvals", href: "/approvals", icon: "✓", label: "My Approval Requests" },
      { id: "r-rep-notes", key: "rep-notes", href: "/rep-notes", icon: "▤", label: "Rep Notes" },
    ],
  },
  {
    label: "8 · SALES SUBMISSION",
    items: [
      { id: "r-submission", key: "sales-submission", href: "/sales-submission", icon: "✓", label: "Sales Submission" },
      { id: "r-submission-steps", icon: "└", label: "Checks · Review · Submit", status: "inside" },
    ],
  },
  {
    label: "9 · COMMUNICATION",
    items: [
      { id: "r-calendar", key: "rep-leads", href: "/rep-leads", icon: "▦", label: "Calendar" },
      { id: "r-comms", icon: "↗", label: "Client Communication Tools", status: "planned" },
      { id: "r-notifications", key: "rep-notifications", href: "/rep-notifications", icon: "●", label: "My Notifications" },
    ],
  },
  {
    label: "10 · DOCUMENTS & TRAINING",
    items: [
      { id: "r-database", key: "rep-database", href: "/rep-database", icon: "▦", label: "Product Database" },
      { id: "r-tools", key: "rep-tools", href: "/rep-tools", icon: "↗", label: "Training & Templates" },
    ],
  },
  {
    label: "11 · REPORTS",
    items: [
      { id: "r-reports", icon: "▤", label: "My Performance Reports", status: "planned" },
    ],
  },
  {
    label: "12 · MY COMMS",
    items: [
      { id: "r-my-comms", key: "commissions", href: "/rep-commissions", icon: "%", label: "My Comms" },
      { id: "r-my-rules", key: "commissions", href: "/rep-commissions", icon: "i", label: "My Comms Rules" },
    ],
  },
  {
    label: "MY ACCOUNT",
    items: [
      { id: "r-access", key: "my-access", href: "/my-access?role=Sales%20Rep", icon: "◉", label: "My Access" },
    ],
  },
];

export function CrmSidebarNav({ active, activeClass = "active", view, previewRep, restricted }: CrmSidebarNavProps) {
  const scopedRep=hostedReview && restricted===true && view==="rep";
  const onLeadPage=scopedRep && (active==="lead-creation" || active==="rep-leads" || active==="client-profile");
  // Each protected page has already checked its own session. Check the other
  // workspace independently before making its existing links available.
  const target=onLeadPage ? "assignment" : scopedRep && active==="sales-submission" ? "lead" : null;
  const [verified,setVerified]=useState<"assignment"|"lead"|null>(null);
  useEffect(()=>{
    if(!target)return;
    const endpoint=target==="lead"?"/api/lead-session":"/api/assigned-session";
    let generation=0;
    async function check(){
      const request=++generation;
      setVerified(null);
      if(document.hidden)return;
      try{
        const response=await fetch(endpoint,{
          credentials:"same-origin",cache:"no-store",redirect:"error",signal:AbortSignal.timeout(12000)
        });
        if(request===generation && response.status===204 && response.headers.get("X-Sales-View")===target)
          setVerified(target);
      }catch{ /* Leave locked. Each destination rechecks current server access. */ }
    }
    void check();
    document.addEventListener("visibilitychange",check);
    return ()=>{++generation;document.removeEventListener("visibilitychange",check);};
  },[target]);
  const canOpen=(id:string,key:CrmNavPage)=>{
    // Calendar shares the local register key, but has no protected calendar route.
    if(scopedRep && id==="r-calendar")return false;
    if(!restricted || active===key)return true;
    if(id==="r-submission")return target==="assignment" && verified===target;
    return (id==="r-lead-form" || id==="r-leads") && (onLeadPage || (target==="lead" && verified===target));
  };
  const items = view === "management" ? managementItems : repItems;
  const calculatorActive = active === "stc-calculator" || active === "prc-calculator" || active === "finance-calculator";
  const classFor = (key: CrmNavPage) => key === active || (key === "finance-calculator" && calculatorActive) ? activeClass : undefined;

  return (
    <nav className={`crm-view-${view}`} aria-label={`${view === "management" ? "Management" : "Rep"} CRM navigation`}>
      <span className="crm-nav-label">1 · DASHBOARDS</span>
      {restricted ? <><span className="crm-nav-static">Management View</span><span className="crm-nav-static">Rep View</span></> : <><Link href="/management-dashboard" className={`crm-nav-pinned ${view === "management" ? "crm-nav-pinned-active" : ""}`}><span>▣</span>Management View</Link>
      <Link href="/rep-dashboard" className={`crm-nav-pinned ${view === "rep" ? "crm-nav-pinned-active" : ""}`}><span>▶</span>Rep View</Link></>}
      {items.map((group) => (
        <details className="crm-nav-section" open={group.items.some((item) => item.key ? Boolean(classFor(item.key)) : false)} key={`${view}-${group.label}`}>
          <summary className="crm-nav-group"><span>{group.label}</span><b aria-hidden="true">⌄</b></summary>
          <div className="crm-nav-links">
            {group.items.map((item) => item.href && item.key && canOpen(item.id,item.key) ? (
              <Link href={scopedRep && item.id==="r-leads" ? "/rep-leads?mode=rep" : item.id === "r-notifications" && previewRep ? `/rep-notifications?rep=${encodeURIComponent(previewRep)}` : item.href} className={`crm-nav-subitem ${classFor(item.key) ?? ""}`} key={`${view}-${item.id}`}>
                <span>{item.icon}</span><em>{item.label}</em>
              </Link>
            ) : (
              <span className={`crm-nav-static crm-nav-${item.status ?? "planned"}`} key={`${view}-${item.id}`}>
                <i>{item.icon}</i><em>{item.label}</em><b>{item.status === "inside" ? "IN PAGE" : restricted && item.href ? "LOCKED" : "PLANNED"}</b>
              </span>
            ))}
          </div>
        </details>
      ))}
    </nav>
  );
}
