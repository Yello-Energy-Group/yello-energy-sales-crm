import Image from "next/image";
import type { Lead, SalesIdentity } from "../lib/supabase";

export function Brand() {
  return (
    <span className="brand">
      <span className="brand-image"><Image src="/yello-energy-group-logo.jpg" alt="Yello Energy Group" width={529} height={139} unoptimized /></span>
      <span className="brand-title">Sales</span>
    </span>
  );
}

export function SignOut({ retry = false }: { retry?: boolean }) {
  return (
    <form method="post" action="/api/session/sign-out">
      <button className={retry ? "button primary" : "button sign-out"} type="submit">
        {retry ? "Retry sign-out" : "Sign out"}
      </button>
    </form>
  );
}

export function SalesShell({
  name, role = "rep", active = "/rep-leads", canSignOut, children,
}: {
  name?: string;
  role?: SalesIdentity["role"];
  active?: string;
  canSignOut: boolean;
  children: React.ReactNode;
}) {
  const director = role === "director";
  const links = [];
  if (role !== "allocator") links.push(["/rep-leads", director ? "Rep View · My Leads" : "My Leads"]);
  if (role !== "rep") links.push(["/lead-management", director ? "Management View · Lead Management" : "Lead Management"]);
  if (name && role !== "allocator") links.push(
    ["/dashboard","Dashboard"], ["/deals","Deals"], ["/communications","Communications"], ["/commissions","Commissions"],
    ["/pricelist","Pricelist"], ["/stc-calculator","Calculators"], ["/training","Training"],
    ["/completed-sales", "Completed sales"], ["/documents", "Documents"],
    ["/price-approvals", "Price approvals"], ["/access-requests", "Access requests"],
  );
  return (
    <>
      <header className="masthead">
        <Brand />
        {(name || canSignOut) && (
          <div className="account">
            {name && <div><strong>{name}</strong><span>{director ? "Director" : role === "rep" ? "Sales Rep" : "Sales Management"}</span></div>}
            {canSignOut && <SignOut />}
          </div>
        )}
      </header>
      <div className="sales-layout">
        <nav aria-label="Sales">
          {links.map(([href, label]) => <a key={href} href={href} aria-current={active === href ? "page" : undefined}>{label}</a>)}
        </nav>
        <main className="workspace">{children}</main>
      </div>
    </>
  );
}

export function LeadStatus({ status }: { status: Lead["lead_status"] }) {
  return <span className="lead-status" data-status={status}>{status}</span>;
}
