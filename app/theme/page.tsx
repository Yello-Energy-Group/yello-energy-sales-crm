import Image from "next/image";
import "./theme.css";

const colours = [
  { name: "Midnight", value: "#07131C", role: "Navigation + authority", className: "midnight" },
  { name: "Carbon", value: "#10232F", role: "Panels + depth", className: "carbon" },
  { name: "Yello Gold", value: "#F7BD23", role: "Primary action", className: "gold" },
  { name: "Energy Orange", value: "#F15A24", role: "Momentum + focus", className: "orange" },
  { name: "Navy Blue", value: "#0B2A56", role: "Guidance + selection", className: "blue" },
  { name: "Success Green", value: "#21C77A", role: "Approved only", className: "green" },
  { name: "Signal Red", value: "#E4472B", role: "Blocked + urgent", className: "red" },
];

export default function ThemeBoard() {
  return (
    <main className="theme-board">
      <header className="theme-nav">
        <div className="theme-logo">
          <Image src="/yello-energy-group-logo.jpg" alt="Yello Energy Group" width={529} height={139} priority />
        </div>
        <div className="theme-nav-copy">
          <span>Yello Sales CRM</span>
          <strong>Design direction 01</strong>
        </div>
        <div className="theme-user"><b>JR</b><span>Good Morning, Jack</span></div>
      </header>

      <section className="theme-hero">
        <div>
          <span className="theme-kicker">Solar Noir</span>
          <h1>Bold Energy.<br /><em>Clear Decisions.</em></h1>
          <p>A confident, high-energy system for the sales floor—strong enough to motivate, clean enough to price a deal without distraction.</p>
          <div className="theme-actions">
            <button className="theme-primary">Let&apos;s Build Your Price <span>→</span></button>
            <button className="theme-secondary">View Your Deals</button>
          </div>
        </div>
        <aside className="theme-pulse">
          <span>Today&apos;s focus</span>
          <h2>Own the Day.</h2>
          <p>You have 4 follow-ups ready and 2 prices waiting for approval.</p>
          <div className="theme-pulse-row"><i /><strong>Everything is moving</strong><small>Live</small></div>
        </aside>
      </section>

      <section className="theme-section">
        <div className="theme-section-heading">
          <div><span>01</span><h2>Colour system</h2></div>
          <p>Gold leads. Orange creates energy. Navy Blue gives calm guidance. Green and red communicate genuine outcomes.</p>
        </div>
        <div className="colour-grid">
          {colours.map((colour) => (
            <article className={`colour-card ${colour.className}`} key={colour.name}>
              <div className="colour-fill" />
              <div><strong>{colour.name}</strong><code>{colour.value}</code><small>{colour.role}</small></div>
            </article>
          ))}
        </div>
      </section>

      <section className="theme-split">
        <article className="type-panel">
          <div className="theme-section-heading compact"><div><span>02</span><h2>Typography</h2></div></div>
          <p className="type-family">BAHNSCHRIFT</p>
          <h3>Price with confidence.</h3>
          <p className="type-body">One modern type family across headings, dropdowns, inputs and pricing. Strong numbers, simple labels and no mixed-font feeling.</p>
          <div className="type-scale"><span>Approved price</span><strong>$12,400</strong><small>10.35 kW · Residential PV</small></div>
        </article>

        <article className="component-panel">
          <div className="theme-section-heading compact"><div><span>03</span><h2>Component style</h2></div></div>
          <div className="field-row">
            <label><span>Client Name</span><input value="Daniel & Priya Singh" readOnly /></label>
            <label><span>System Type</span><select defaultValue="PV"><option>PV</option></select></label>
          </div>
          <div className="status-row">
            <span className="status approved"><i /> Approved price</span>
            <span className="status guidance"><i /> Your next step</span>
            <span className="status review"><i /> Needs review</span>
            <span className="status blocked"><i /> Action required</span>
          </div>
          <div className="mini-price-card">
            <div><span>Recommended package</span><h3>10.35 kW Talesun</h3><p>23 × 450W panels · 10 kW inverter</p></div>
            <div className="mini-price"><small>Your approved price</small><strong>$8,000</strong><button>Select package</button></div>
          </div>
        </article>
      </section>

      <footer className="theme-footer">
        <div><span>Direction 01</span><strong>Solar Noir</strong></div>
        <p>This is the first visual pick for review. Once approved, it becomes the shared design system for the Client Profile and every later CRM screen.</p>
      </footer>
    </main>
  );
}
