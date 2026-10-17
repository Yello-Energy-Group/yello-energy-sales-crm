import "./palette-review.css";

const families = [
  {
    name: "Blood Red",
    note: "Deep, controlled and serious",
    approved: "#AA1624",
    shades: [
      ["Red 01", "#4A0712"], ["Red 02", "#650A17"], ["Red 03", "#7A0C19"], ["Red 04", "#92101D"], ["Red 05", "#AA1624"],
    ],
  },
  {
    name: "Navy Green",
    note: "Calm, premium and close to navy",
    approved: "#10786A",
    shades: [
      ["Green 01", "#042E2B"], ["Green 02", "#063D38"], ["Green 03", "#085048"], ["Green 04", "#0B6357"], ["Green 05", "#10786A"],
    ],
  },
  {
    name: "Burnt Orange",
    note: "Richer and less fluorescent",
    approved: "#E86C20",
    shades: [
      ["Orange 01", "#7A2B0B"], ["Orange 02", "#9B3A0D"], ["Orange 03", "#B94A10"], ["Orange 04", "#D45A14"], ["Orange 05", "#E86C20"],
    ],
  },
  {
    name: "Yello Gold",
    note: "Warm decision colour with depth",
    approved: "#FFD05A",
    shades: [
      ["Gold 01", "#8F6200"], ["Gold 02", "#B27C00"], ["Gold 03", "#D49A08"], ["Gold 04", "#F0B51A"], ["Gold 05", "#FFD05A"],
    ],
  },
] as const;

function textColour(hex: string) {
  const value = Number.parseInt(hex.slice(1), 16);
  const r = value >> 16;
  const g = (value >> 8) & 255;
  const b = value & 255;
  return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? "#132033" : "#FFFFFF";
}

export default function PaletteReview() {
  return (
    <main className="palette-page">
      <header>
        <span>Yello CRM · Colour Approval</span>
        <h1>Choose One Shade from Each Family.</h1>
        <p>Colours only. No component styling has been applied yet.</p>
      </header>
      <section className="palette-families">
        {families.map((family) => (
          <article className="palette-family" key={family.name}>
            <div className="palette-family-title"><div><span>{family.name}</span><strong>{family.note}</strong></div><small>Approved · 05</small></div>
            <div className="palette-row">
              {family.shades.map(([name, hex]) => (
                <div className={`palette-swatch ${family.approved === hex ? "approved" : ""}`} key={hex} style={{ background: hex, color: textColour(hex) }}>
                  <span>{name}</span><strong>{hex}</strong>{family.approved === hex && <b>✓ Approved</b>}
                </div>
              ))}
            </div>
          </article>
        ))}
      </section>
      <footer>Approved palette: Red 05 · Green 05 · Orange 05 · Gold 05</footer>
    </main>
  );
}
