import Image from "next/image";
import "./client-profile.css";

const profileFields = [
  ["Client Name", "Preview Residential Client"],
  ["System Type", "PV"],
  ["Site Type", "Residential"],
  ["Building Type", "Torrens Title"],
  ["Phase Type", "Single Phase"],
  ["Roof Type", "Tile"],
  ["Height", "Double"],
];

export default function ClientProfilePreview() {
  return (
    <main className="client-app">
      <aside className="client-sidebar">
        <div className="client-logo"><Image src="/yello-energy-group-logo.jpg" alt="Yello Energy Group" width={529} height={139} priority /></div>
        <nav aria-label="CRM navigation">
          <a><span>⌂</span>Home</a><a><span>◉</span>Leads</a><a className="active"><span>◆</span>Deals</a>
          <a><span>▦</span>Calendar</a><a><span>◎</span>Pricing</a><a><span>✓</span>Approvals</a>
        </nav>
        <div className="client-sidebar-help"><span>Need a Hand?</span><strong>We&apos;re Here to Help.</strong><button>Open Sales Support</button></div>
        <div className="client-sidebar-user"><b>JR</b><div><strong>Jack Rep</strong><span>Sales Representative</span></div></div>
      </aside>

      <section className="client-workspace">
        <header className="client-topbar">
          <div><span>Client Profile</span><strong>Everything About This Job, in One Place.</strong></div>
          <label><span>⌕</span><input placeholder="Search clients or deals" /></label>
          <button className="client-alert" aria-label="Notifications">●</button>
        </header>

        <div className="client-content">
          <div className="client-breadcrumb">Deals <b>›</b> Preview Residential Client</div>
          <section className="client-profile-head">
            <div className="client-avatar">PR</div>
            <div className="client-name"><span>Residential Opportunity</span><h1>Preview Residential Client</h1><p>Your project details are ready. Complete the remaining site information, then move straight into approved pricing.</p></div>
            <div className="client-head-actions"><button className="client-quiet">Edit Profile</button><button className="client-decision">Continue to Pricing <b>→</b></button></div>
          </section>

          <section className="client-status-strip">
            <div><span>Profile Status</span><strong><i /> Ready to Continue</strong></div><div><span>System Type</span><strong>PV</strong></div>
            <div><span>Site Type</span><strong>Residential</strong></div><div><span>Files</span><strong>2 Linked</strong></div>
          </section>

          <div className="client-grid">
            <section className="client-card details-card">
              <div className="client-card-heading"><div><span>Project Details</span><h2>Client &amp; Site Information</h2></div><button>Edit</button></div>
              <div className="client-fields">{profileFields.map(([label, value]) => <div key={label}><span>{label}</span><strong>{value}</strong></div>)}</div>
            </section>

            <aside className="client-card next-card">
              <span>Your Next Move</span><h2>Build the Right Price.</h2><p>The essential profile and site details are ready. We can now filter the pricelist for this project.</p>
              <ul><li><i>✓</i>Client selected</li><li><i>✓</i>Site details confirmed</li><li><i>✓</i>Correct price family ready</li></ul>
              <button>Continue to Pricing <b>→</b></button>
            </aside>

            <section className="client-card files-card">
              <div className="client-card-heading"><div><span>Upload Files</span><h2>Documents Linked to This Job</h2></div><button>+ Add Files</button></div>
              <div className="client-files">
                <article><b>PDF</b><div><strong>Preview Residential Client - bill.pdf</strong><span>Electricity bill · Ready to use</span></div><button>•••</button></article>
                <article><b>JPG</b><div><strong>Preview Residential Client - meter.jpg</strong><span>Meter photo · Ready to use</span></div><button>•••</button></article>
              </div>
            </section>

            <section className="client-card activity-card">
              <div className="client-card-heading"><div><span>Customer Journey</span><h2>What&apos;s Happened So Far</h2></div></div>
              <div className="client-timeline"><article><i /><div><strong>Client Profile Completed</strong><span>Today · Jack Rep</span></div></article><article><i /><div><strong>Deal Created</strong><span>Yesterday · New residential enquiry</span></div></article></div>
            </section>
          </div>
        </div>
      </section>
    </main>
  );
}
