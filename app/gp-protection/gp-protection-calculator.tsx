"use client";

import { crmDateFormatter } from "@/lib/crm-date.mjs";
import { useMemo, useState } from "react";
import { CalculatorShell } from "@/components/calculator-shell";
import styles from "./gp-protection.module.css";

type PriceSet = { fullPrice: number; repPrice: number; minimumPrice: number; fullPercent: number; repPercent: number; minimumPercent: number };
type Package = PriceSet & { id: string; product: string; category: string; brand: string; systemSizeKw: number; inverterBrand: string; inverterSize: string; netCost: number; sourceRow: number };
type PackageOverride = PriceSet & { updatedOn: string };
type EditStep = "edit" | "review";

const money = new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD", maximumFractionDigits: 0 });
const number = new Intl.NumberFormat("en-AU", { maximumFractionDigits: 3 });

function displayProduct(product: string) { return product === "PV Only" ? "PV System" : product; }
function sourceDate(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return "Date unavailable";
  return crmDateFormatter({ day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(year, month - 1, day)));
}
function todayInSydney() { return new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: "Australia/Sydney" }).format(new Date()); }
function derivedPercent(price: number, netCost: number) { return price > 0 ? Math.round(((price - netCost) / price) * 100) : 0; }

export function GpProtectionCalculator({ packages, sourceVersion, sourceUpdatedOn }: { packages: Package[]; sourceVersion: string; sourceUpdatedOn: string }) {
  const products = useMemo(() => [...new Set(packages.map((item) => item.product))].sort(), [packages]);
  const initialProduct = products[0] ?? "";
  const brandsFor = (product: string) => [...new Set(packages.filter((item) => item.product === product).map((item) => item.brand))].sort();
  const [draftProduct, setDraftProduct] = useState(initialProduct);
  const [draftSize, setDraftSize] = useState("all");
  const [draftBrands, setDraftBrands] = useState<string[]>(brandsFor(initialProduct));
  const [appliedProduct, setAppliedProduct] = useState(initialProduct);
  const [appliedSize, setAppliedSize] = useState("all");
  const [appliedBrands, setAppliedBrands] = useState<string[]>(brandsFor(initialProduct));
  const [overrides, setOverrides] = useState<Record<string, PackageOverride>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editStep, setEditStep] = useState<EditStep>("edit");
  const [editPrices, setEditPrices] = useState({ fullPrice: "", repPrice: "", minimumPrice: "" });
  const [editError, setEditError] = useState("");

  const availableBrands = useMemo(() => brandsFor(draftProduct), [draftProduct, packages]);
  const availableSizes = useMemo(() => [...new Set(packages.filter((item) => item.product === draftProduct).map((item) => item.systemSizeKw))].sort((a, b) => a - b), [draftProduct, packages]);
  const visiblePackages = useMemo(() => packages.filter((item) => item.product === appliedProduct).filter((item) => appliedSize === "all" || String(item.systemSizeKw) === appliedSize).filter((item) => appliedBrands.includes(item.brand)).sort((a, b) => a.systemSizeKw - b.systemSizeKw || a.brand.localeCompare(b.brand) || a.inverterSize.localeCompare(b.inverterSize)), [packages, appliedProduct, appliedSize, appliedBrands]);
  const editingPackage = packages.find((item) => item.id === editingId) ?? null;
  const activePrices = (item: Package): PackageOverride => overrides[item.id] ?? { ...item, updatedOn: sourceUpdatedOn };

  function selectProduct(product: string) { const nextBrands = brandsFor(product); setDraftProduct(product); setDraftSize("all"); setDraftBrands(nextBrands); }
  function toggleBrand(brand: string) { setDraftBrands((current) => current.includes(brand) ? current.filter((item) => item !== brand) : [...current, brand]); }
  function applySearch() { setAppliedProduct(draftProduct); setAppliedSize(draftSize); setAppliedBrands(draftBrands); }
  function clearSearch() { const product = products[0] ?? ""; const brands = brandsFor(product); setDraftProduct(product); setDraftSize("all"); setDraftBrands(brands); setAppliedProduct(product); setAppliedSize("all"); setAppliedBrands(brands); }
  function openEditor(item: Package) { const prices = activePrices(item); setEditingId(item.id); setEditStep("edit"); setEditError(""); setEditPrices({ fullPrice: String(prices.fullPrice), repPrice: String(prices.repPrice), minimumPrice: String(prices.minimumPrice) }); }
  function closeEditor() { setEditingId(null); setEditStep("edit"); setEditError(""); }
  function reviewChanges() {
    const fullPrice = Number(editPrices.fullPrice), repPrice = Number(editPrices.repPrice), minimumPrice = Number(editPrices.minimumPrice);
    if (![fullPrice, repPrice, minimumPrice].every((value) => Number.isFinite(value) && value > 0)) { setEditError("Enter a valid positive price for all three GP levels."); return; }
    if (!(fullPrice >= repPrice && repPrice >= minimumPrice)) { setEditError("Full GP must be at least Rep GP, and Rep GP must be at least Minimum GP."); return; }
    setEditError(""); setEditStep("review");
  }
  function confirmChanges() {
    if (!editingPackage) return;
    const fullPrice = Number(editPrices.fullPrice), repPrice = Number(editPrices.repPrice), minimumPrice = Number(editPrices.minimumPrice);
    setOverrides((current) => ({ ...current, [editingPackage.id]: { fullPrice, repPrice, minimumPrice, fullPercent: derivedPercent(fullPrice, editingPackage.netCost), repPercent: derivedPercent(repPrice, editingPackage.netCost), minimumPercent: derivedPercent(minimumPrice, editingPackage.netCost), updatedOn: todayInSydney() } }));
    closeEditor();
  }

  const proposed = editingPackage ? { fullPrice: Number(editPrices.fullPrice), repPrice: Number(editPrices.repPrice), minimumPrice: Number(editPrices.minimumPrice), fullPercent: derivedPercent(Number(editPrices.fullPrice), editingPackage.netCost), repPercent: derivedPercent(Number(editPrices.repPrice), editingPackage.netCost), minimumPercent: derivedPercent(Number(editPrices.minimumPrice), editingPackage.netCost) } : null;

  return <CalculatorShell active="gp-protection" title="GP Protection" eyebrow="ADMINISTRATOR ONLY" description="Compare the approved Full GP, Rep GP and Minimum GP price levels. Price changes require a separate review and confirmation step." showCalculatorTabs={false} accessLabel="Administrator">
    <section className={styles.workspace}>
      <aside className={styles.filters} aria-label="GP price search">
        <header><span>SEARCH GP PRICES</span><h2>Find and compare</h2><p>Choose a product, size and one or more brands.</p></header>
        <label><span>Search by Product</span><select value={draftProduct} onChange={(event) => selectProduct(event.target.value)}>{products.map((product) => <option value={product} key={product}>{displayProduct(product)}</option>)}</select></label>
        <label><span>Search by Size</span><select value={draftSize} onChange={(event) => setDraftSize(event.target.value)}><option value="all">All sizes</option>{availableSizes.map((size) => <option value={String(size)} key={size}>{number.format(size)} kW</option>)}</select></label>
        <fieldset><legend>Search by Brand</legend><div className={styles.brandOptions}>{availableBrands.map((brand) => <label className={draftBrands.includes(brand) ? styles.brandSelected : ""} key={brand}><input type="checkbox" checked={draftBrands.includes(brand)} onChange={() => toggleBrand(brand)} /><span>{brand}</span></label>)}</div></fieldset>
        {draftBrands.length === 0 && <p className={styles.filterWarning}>Select at least one brand to return results.</p>}
        <div className={styles.filterActions}><button type="button" onClick={applySearch} disabled={draftBrands.length === 0}>Submit</button><button type="button" onClick={clearSearch}>Clear</button></div>
        <small>Sizes are supplied only by the selected product. Multiple brands can be displayed together.</small>
      </aside>

      <section className={styles.results}>
        <header className={styles.resultsHeader}><div><span>CONTROLLED PRICE REGISTER</span><h2>GP Price Comparison</h2><p>{visiblePackages.length} approved package{visiblePackages.length === 1 ? "" : "s"} shown</p></div><div className={styles.sourceStamp}><span>Source updated</span><strong>{sourceDate(sourceUpdatedOn)}</strong><small>{sourceVersion}</small></div></header>
        <div className={styles.resultList}>
          {visiblePackages.map((item) => { const prices = activePrices(item); return <article className={styles.resultRow} key={item.id}>
            <header><div><span>{displayProduct(item.product)} · {item.category}</span><h3>{item.brand} · {number.format(item.systemSizeKw)} kW</h3><p>{item.inverterBrand} {item.inverterSize} · Source row {item.sourceRow}</p></div><div className={styles.rowUpdate}><span>Last Updated</span><strong>{sourceDate(prices.updatedOn)}</strong>{overrides[item.id] && <small>Session update</small>}</div><button className={styles.editButton} type="button" onClick={() => openEditor(item)}>Edit</button></header>
            <div className={styles.priceGrid}><div><span>Full GP</span><strong>{money.format(prices.fullPrice)}</strong><b>{prices.fullPercent}% GP</b></div><div><span>Rep GP</span><strong>{money.format(prices.repPrice)}</strong><b>{prices.repPercent}% GP</b></div><div><span>Minimum GP</span><strong>{money.format(prices.minimumPrice)}</strong><b>{prices.minimumPercent}% GP</b></div></div>
          </article>; })}
          {visiblePackages.length === 0 && <div className={styles.empty}>No approved GP prices match these filters.</div>}
        </div>
      </section>
    </section>

    {editingPackage && <div className={styles.backdrop} role="presentation" onMouseDown={(event) => { if (event.currentTarget === event.target) closeEditor(); }}><section className={styles.editor} role="dialog" aria-modal="true" aria-labelledby="gp-editor-title">
      <header><div><span>PROTECTED PRICE EDIT · STEP {editStep === "edit" ? "1 OF 2" : "2 OF 2"}</span><h2 id="gp-editor-title">{editingPackage.brand} · {number.format(editingPackage.systemSizeKw)} kW</h2><p>{displayProduct(editingPackage.product)} · {editingPackage.inverterBrand} {editingPackage.inverterSize}</p></div><button type="button" aria-label="Close price editor" onClick={closeEditor}>×</button></header>
      {editStep === "edit" ? <><div className={styles.editGrid}>
        <label><span>New Full GP Price</span><div><b>$</b><input type="number" min="1" value={editPrices.fullPrice} onChange={(event) => setEditPrices((current) => ({ ...current, fullPrice: event.target.value }))} /></div></label>
        <label><span>New Rep GP Price</span><div><b>$</b><input type="number" min="1" value={editPrices.repPrice} onChange={(event) => setEditPrices((current) => ({ ...current, repPrice: event.target.value }))} /></div></label>
        <label><span>New Minimum GP Price</span><div><b>$</b><input type="number" min="1" value={editPrices.minimumPrice} onChange={(event) => setEditPrices((current) => ({ ...current, minimumPrice: event.target.value }))} /></div></label>
      </div><p className={styles.editorNote}>GP percentages are recalculated from the controlled Net Cost. The approved source remains unchanged until Step 2 is confirmed.</p>{editError && <p className={styles.editError}>{editError}</p>}<footer><button type="button" onClick={closeEditor}>Cancel</button><button type="button" onClick={reviewChanges}>Review Changes</button></footer></>
      : proposed ? <><div className={styles.reviewGrid}>{([["Full GP", activePrices(editingPackage).fullPrice, activePrices(editingPackage).fullPercent, proposed.fullPrice, proposed.fullPercent], ["Rep GP", activePrices(editingPackage).repPrice, activePrices(editingPackage).repPercent, proposed.repPrice, proposed.repPercent], ["Minimum GP", activePrices(editingPackage).minimumPrice, activePrices(editingPackage).minimumPercent, proposed.minimumPrice, proposed.minimumPercent]] as const).map(([label, oldPrice, oldPercent, newPrice, newPercent]) => <article key={label}><span>{label}</span><div><small>Current</small><strong>{money.format(oldPrice)} · {oldPercent}%</strong></div><b>→</b><div><small>New</small><strong>{money.format(newPrice)} · {newPercent}%</strong></div></article>)}</div><p className={styles.confirmWarning}>Confirming changes the protected management price for this working session and records today as the Last Updated date. Production saving requires the authorised server and permanent audit log.</p><footer><button type="button" onClick={() => setEditStep("edit")}>Back</button><button type="button" onClick={confirmChanges}>Confirm Price Change</button></footer></> : null}
    </section></div>}
  </CalculatorShell>;
}
