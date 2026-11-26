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
  name, role = "rep", canSignOut, children,
}: {
  name?: string;
  role?: SalesIdentity["role"];
  canSignOut: boolean;
  children: React.ReactNode;
}) {
  const isRep = role === "rep";
  return (
    <>
      <header className="masthead">
        <Brand />
        {(name || canSignOut) && (
          <div className="account">
            {name && <div><strong>{name}</strong><span>{isRep ? "Sales Rep" : "Sales Management"}</span></div>}
            {canSignOut && <SignOut />}
          </div>
        )}
      </header>
      <div className="sales-layout">
        <nav aria-label="Sales">
          <a href={isRep ? "/rep-leads" : "/lead-management"} aria-current="location">{isRep ? "My Leads" : "Lead Management"}</a>
        </nav>
        <main className="workspace">{children}</main>
      </div>
    </>
  );
}

export function LeadStatus({ status }: { status: Lead["lead_status"] }) {
  return <span className="lead-status" data-status={status}>{status}</span>;
}
