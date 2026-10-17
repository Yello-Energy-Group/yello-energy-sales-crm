import "./formatting-standard.css";

const typeRows = [
  ["Display Heading", "52 px", "38 px", "700"],
  ["Page Heading", "36 px", "30 px", "700"],
  ["Section Heading", "24 px", "22 px", "700"],
  ["Card Heading", "18 px", "18 px", "650"],
  ["Menu & Body", "14 px", "14 px", "500–600"],
  ["Field Label", "11 px", "11 px", "650"],
] as const;

export default function FormattingStandard() {
  return (
    <main className="format-page">
      <header className="format-hero">
        <span>Yello CRM · Final Formatting Standard</span>
        <h1>One System.<br />Every Screen.</h1>
        <p>These rules remove guesswork from headings, menus, fields, spacing and responsive layouts.</p>
      </header>

      <section className="format-section">
        <div className="format-heading"><span>01</span><div><h2>Typography Hierarchy</h2><p>Every heading is equal to or stronger than the content it introduces.</p></div></div>
        <div className="type-table">
          <div className="type-table-head"><span>Style</span><span>Desktop</span><span>Mobile</span><span>Weight</span></div>
          {typeRows.map((row) => <div className="type-table-row" key={row[0]}><strong>{row[0]}</strong><span>{row[1]}</span><span>{row[2]}</span><span>{row[3]}</span></div>)}
        </div>
        <div className="hierarchy-example"><div><span>PAGE HEADING · 36 PX</span><h2>Build the Right Price.</h2><p>Clear supporting copy sits below the heading at a comfortable reading size.</p></div><nav><span>MENU · 14 PX</span><a className="active">Overview</a><a>Site Details</a><a>Documents</a></nav></div>
      </section>

      <section className="format-section split">
        <article>
          <div className="format-heading compact"><span>02</span><div><h2>Controls &amp; Cards</h2><p>One physical rhythm across the app.</p></div></div>
          <div className="control-specs"><div><strong>48 px</strong><span>Inputs and dropdowns</span></div><div><strong>48 px</strong><span>Primary buttons</span></div><div><strong>10 px</strong><span>Control corners</span></div><div><strong>16 px</strong><span>Card corners</span></div></div>
          <div className="control-demo"><label><span>Client Name</span><input value="Preview Residential Client" readOnly /></label><button>Continue to Pricing →</button></div>
        </article>
        <article>
          <div className="format-heading compact"><span>03</span><div><h2>Spacing Rhythm</h2><p>Consistent gaps stop pages feeling crowded.</p></div></div>
          <div className="spacing-scale"><div><i style={{width:4}} /><span>4</span></div><div><i style={{width:8}} /><span>8</span></div><div><i style={{width:12}} /><span>12</span></div><div><i style={{width:16}} /><span>16</span></div><div><i style={{width:24}} /><span>24</span></div><div><i style={{width:32}} /><span>32</span></div><div><i style={{width:48}} /><span>48</span></div><div><i style={{width:64}} /><span>64</span></div></div>
          <p className="spacing-note">Use 8–16 px inside controls, 16–24 px inside cards, and 32–64 px between major sections.</p>
        </article>
      </section>

      <section className="format-section">
        <div className="format-heading"><span>04</span><div><h2>Responsive Rules</h2><p>The hierarchy stays intact when the layout changes size.</p></div></div>
        <div className="responsive-grid"><article><b>Desktop</b><strong>12-column layout</strong><span>Maximum content width 1440 px · 24 px gaps</span></article><article><b>Tablet</b><strong>6-column layout</strong><span>Cards reduce to two columns · navigation condenses</span></article><article><b>Mobile</b><strong>Single-column layout</strong><span>16 px page edges · full-width controls · no tiny text</span></article></div>
      </section>

      <section className="format-section">
        <div className="format-heading"><span>05</span><div><h2>Non-Negotiable Checks</h2><p>Every new screen must pass these before review.</p></div></div>
        <div className="check-grid"><span>✓ One approved font family</span><span>✓ Heading hierarchy is obvious</span><span>✓ Colours keep their assigned role</span><span>✓ Buttons and fields use standard height</span><span>✓ Spacing follows the fixed scale</span><span>✓ Desktop and mobile are both checked</span><span>✓ No clipped or wrapped controls</span><span>✓ Contrast remains readable</span></div>
      </section>

      <footer className="format-footer"><span>Final Review Point</span><strong>Approve this once, then every page follows it.</strong></footer>
    </main>
  );
}
