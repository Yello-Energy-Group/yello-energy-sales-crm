import Image from "next/image";
import { CLIENT_TYPE_LABEL } from "@/lib/leads/lead-management";
import "./theme-two.css";

export default function ThemeTwo() {
  return (
    <main className="horizon">
      <header className="horizon-nav">
        <div className="horizon-logo"><Image src="/yello-energy-group-logo.jpg" alt="Yello Energy Group" width={529} height={139} priority /></div>
        <nav><a className="active">Home</a><a>Deals</a><a>Pricing</a><a>Calculators</a></nav>
        <div className="horizon-user"><span>Good Morning, Jack</span><b>JR</b></div>
      </header>

      <section className="horizon-hero">
        <div className="horizon-message">
          <span>Design Direction 02 · Navy Horizon</span>
          <h1>Know the Next Move.<br /><em>Close with Confidence.</em></h1>
          <p>A calmer, lighter CRM direction built around one strong Navy Blue foundation and one unmistakable Gold decision colour.</p>
          <div className="horizon-actions"><button>Start a New Price <b>→</b></button><a>View Your Deals</a></div>
        </div>

        <aside className="horizon-day">
          <div className="horizon-day-heading"><div><span>Your Day</span><h2>Ready When You Are.</h2></div><b>4</b></div>
          <div className="horizon-task"><i>01</i><div><strong>Follow Up with Daniel Singh</strong><span>Residential PV · Proposal viewed</span></div><button>Open</button></div>
          <div className="horizon-task"><i>02</i><div><strong>Complete the Price for Nova Foods</strong><span>Commercial · Details ready</span></div><button>Open</button></div>
          <div className="horizon-progress"><span>Today&apos;s Progress</span><div><i /></div><strong>6 of 9 actions completed</strong></div>
        </aside>
      </section>

      <section className="horizon-system">
        <div className="horizon-heading"><span>Simple Colour Roles</span><h2>Less Colour. More Meaning.</h2><p>Navy Blue owns the environment. Gold means decide or continue. Green and red appear only when the system confirms an outcome.</p></div>
        <div className="horizon-colours">
          <article className="royal"><i /><div><strong>Navy Blue</strong><code>#082B5C</code><small>Headings · navigation · selected states</small></div></article>
          <article className="porcelain"><i /><div><strong>Porcelain</strong><code>#F5F7FA</code><small>Page background · breathing room</small></div></article>
          <article className="sun"><i /><div><strong>Decision Gold</strong><code>#F7BD23</code><small>Primary decisions · next actions</small></div></article>
          <article className="ink"><i /><div><strong>Deep Ink</strong><code>#142033</code><small>Body copy · important figures</small></div></article>
        </div>
      </section>

      <section className="horizon-preview">
        <div className="horizon-heading small"><span>Live Component Example</span><h2>One Visual Language Across Every Screen.</h2></div>
        <div className="horizon-form">
          <div className="horizon-form-head"><div><span>Project Requirement</span><h3>Let&apos;s Set Up Your Job.</h3></div><strong>Step 1 of 3</strong></div>
          <div className="horizon-fields">
            <label><span>Client Name</span><input value="Daniel & Priya Singh" readOnly /></label>
            <label><span>System Type</span><select defaultValue="PV"><option>PV</option></select></label>
            <label><span>{CLIENT_TYPE_LABEL}</span><select defaultValue="Residential"><option>Residential</option></select></label>
          </div>
          <div className="horizon-decision"><div><span>Everything Looks Ready</span><strong>We&apos;ll use the approved residential pricing.</strong></div><button>Continue to Pricing <b>→</b></button></div>
        </div>
      </section>

      <footer className="horizon-footer"><div><span>Direction 02</span><strong>Navy Horizon</strong></div><p>Same font you approved. A lighter and calmer alternative using Navy Blue as the environment and Gold only when a decision is needed.</p></footer>
    </main>
  );
}
