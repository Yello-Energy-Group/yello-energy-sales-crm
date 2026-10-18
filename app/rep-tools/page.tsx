import Image from "next/image";
import Link from "next/link";
import "./rep-tools.css";

const financeApplications = [
  "Plenti",
  "Brighte",
  "Energy Eaze",
  "Creditex",
  "NSW Rebate - Plenti",
  "NSW Rebate - Brighte",
] as const;

export default function RepToolsPage() {
  return (
    <main className="rt-app">
      <aside className="rt-sidebar">
        <div className="rt-logo"><Image src="/yello-energy-group-logo.jpg" alt="Yello Energy Group" width={529} height={139} priority /></div>
        <nav aria-label="CRM navigation">
          <Link href="/lead-management">⌂ <span>Home</span></Link>
          <Link href="/client-profile">◆ <span>Client Profile</span></Link>
          <Link href="/">◎ <span>Pricing</span></Link>
          <a className="active">↗ <span>Rep Tools</span></a>
        </nav>
      </aside>
      <section className="rt-workspace">
        <header><span>REP TOOLS</span><strong>Everything You Need to Move the Deal Forward.</strong></header>
        <div className="rt-content">
          <section className="rt-hero"><span>FINANCE APPLICATIONS</span><h1>Apply With the Approved Provider.</h1><p>Choose the provider confirmed for the client. Approved partner portal links will open in a separate tab once management supplies and verifies them.</p></section>
          <section className="rt-grid" aria-label="Finance application links">
            {financeApplications.map((provider) => <article key={provider}><div><span>APPROVED PROVIDER</span><h2>{provider}</h2></div><button type="button" disabled title="Management must supply the approved partner portal URL">Application Link Pending</button></article>)}
          </section>
          <aside className="rt-note"><b>Protected link control</b><span>No public or guessed finance URL has been added. Management must provide the authorised rep or partner portal hyperlink before these buttons are enabled.</span></aside>
        </div>
      </section>
    </main>
  );
}
