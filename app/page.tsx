"use client";

import { useMemo, useState } from "react";
import { currency, pricePackages, type PricePackage } from "@/lib/pricelist-data";

const categories = ["All PV", "Residential PV", "Commercial PV"] as const;

function SearchIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m21 21-4.35-4.35m2.35-5.65a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z" /></svg>;
}

function ArrowIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14m-5-5 5 5-5 5" /></svg>;
}

function PackageCard({ item, selected, onToggle }: { item: PricePackage; selected: boolean; onToggle: () => void }) {
  return (
    <article className={`package-card ${selected ? "selected" : ""}`}>
      <div className="package-topline">
        <span className="category-label">{item.category}</span>
        <span className="availability"><i />{item.availability}</span>
      </div>
      <div className="package-heading">
        <div className="brand-mark">{item.brand.slice(0, 1)}</div>
        <div>
          <h3>{item.systemSizeKw} kW {item.brand} solar</h3>
          <p>{item.panelCount} × {item.panelWattage}W panels</p>
        </div>
      </div>
      <div className="spec-grid">
        <div><span>Inverter</span><strong>{item.inverterBrand}</strong></div>
        <div><span>Configuration</span><strong>{item.inverter}</strong></div>
      </div>
      <div className="price-row">
        <div><span>Approved price</span><strong>{currency.format(item.approvedPrice)}</strong></div>
        <button className={selected ? "selected-button" : "compare-button"} onClick={onToggle} aria-pressed={selected}>
          {selected ? "Selected" : "Compare"}
        </button>
      </div>
    </article>
  );
}

export default function Home() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<(typeof categories)[number]>("All PV");
  const [brand, setBrand] = useState("All brands");
  const [selected, setSelected] = useState<string[]>([]);
  const [showComparison, setShowComparison] = useState(false);

  const filtered = useMemo(() => {
    const search = query.trim().toLowerCase();
    return pricePackages.filter((item) => {
      const inCategory = category === "All PV" || item.category === category;
      const inBrand = brand === "All brands" || item.brand === brand;
      const searchable = `${item.brand} ${item.systemSizeKw} ${item.inverterBrand} ${item.inverter}`.toLowerCase();
      return inCategory && inBrand && (!search || searchable.includes(search));
    });
  }, [brand, category, query]);

  const compared = selected.map((id) => pricePackages.find((item) => item.id === id)).filter(Boolean) as PricePackage[];

  function toggle(id: string) {
    setSelected((current) => {
      if (current.includes(id)) return current.filter((item) => item !== id);
      if (current.length >= 5) return current;
      return [...current, id];
    });
  }

  return (
    <main>
      <header className="topbar">
        <a className="logo" href="#" aria-label="Yello Energy home"><span>Y</span><b>YELLO</b><em>ENERGY</em></a>
        <nav aria-label="Main navigation">
          <a className="active" href="#pricing">Pricing</a>
          <a href="#price-match">Price match</a>
          <a href="#calculators">Calculators</a>
          <a href="#projects">Projects</a>
        </nav>
        <div className="profile"><span>JR</span><div><strong>Jack Rep</strong><small>Sales representative</small></div></div>
      </header>

      <section className="page-shell" id="pricing">
        <div className="eyebrow"><span /> Approved sales pricing</div>
        <div className="hero-row">
          <div>
            <h1>Find the right system.<br />Quote with confidence.</h1>
            <p>Search approved packages, check product options and compare up to five systems side by side.</p>
          </div>
          <aside className="review-card">
            <span>Pricing status</span>
            <strong>PV pricing is live</strong>
            <p>Battery and combo packages remain under management review.</p>
          </aside>
        </div>

        <div className="status-strip" aria-label="Pricing category status">
          <div className="status-item ready"><span>PV</span><div><strong>Solar systems</strong><small>Approved & ready</small></div></div>
          <div className="status-item review"><span>BAT</span><div><strong>Battery systems</strong><small>Management review</small></div></div>
          <div className="status-item pending"><span>COM</span><div><strong>PV + battery</strong><small>In preparation</small></div></div>
          <div className="status-item pending"><span>C&I</span><div><strong>Cabinet storage</strong><small>Planned</small></div></div>
        </div>

        <section className="catalogue">
          <div className="catalogue-heading">
            <div><h2>Approved pricelist</h2><p>{filtered.length} solar packages available</p></div>
            <div className="source-chip"><i /> Verified pricing source</div>
          </div>

          <div className="filters">
            <label className="search-box"><SearchIcon /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by size, panel or inverter…" /></label>
            <select value={brand} onChange={(event) => setBrand(event.target.value)} aria-label="Filter by brand">
              <option>All brands</option><option>Talesun</option><option>JA Solar</option><option>Trina</option>
            </select>
            <div className="category-tabs">
              {categories.map((item) => <button key={item} className={category === item ? "active" : ""} onClick={() => setCategory(item)}>{item}</button>)}
            </div>
          </div>

          {filtered.length ? <div className="package-grid">{filtered.map((item) => <PackageCard key={item.id} item={item} selected={selected.includes(item.id)} onToggle={() => toggle(item.id)} />)}</div> : <div className="empty"><h3>No packages found</h3><p>Try another size, brand or inverter search.</p></div>}
        </section>
      </section>

      {selected.length > 0 && <div className="compare-tray">
        <div><span>{selected.length}</span><p><strong>Systems selected</strong><small>{selected.length < 5 ? `Choose up to ${5 - selected.length} more` : "Comparison is full"}</small></p></div>
        <button onClick={() => setShowComparison(true)}>Compare systems <ArrowIcon /></button>
      </div>}

      {showComparison && <div className="modal-backdrop" role="presentation" onMouseDown={() => setShowComparison(false)}>
        <section className="comparison-modal" role="dialog" aria-modal="true" aria-labelledby="comparison-title" onMouseDown={(event) => event.stopPropagation()}>
          <div className="modal-heading"><div><span>Side-by-side</span><h2 id="comparison-title">System comparison</h2></div><button onClick={() => setShowComparison(false)} aria-label="Close comparison">×</button></div>
          <div className="comparison-grid">{compared.map((item) => <article key={item.id}><span>{item.brand}</span><h3>{item.systemSizeKw} kW</h3><strong>{currency.format(item.approvedPrice)}</strong><dl><div><dt>Panels</dt><dd>{item.panelCount} × {item.panelWattage}W</dd></div><div><dt>Inverter</dt><dd>{item.inverterBrand}</dd></div><div><dt>Setup</dt><dd>{item.inverter}</dd></div></dl><button onClick={() => toggle(item.id)}>Remove</button></article>)}</div>
          <div className="modal-note">Prices shown are approved selling prices. Lower-price requests will follow the separate approval process.</div>
        </section>
      </div>}
    </main>
  );
}

