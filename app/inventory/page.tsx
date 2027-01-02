"use client";

import { CrmScrollArea } from "@/components/crm-scroll-area";
import { CLIENT_TYPE_LABEL } from "@/lib/leads/lead-management";

import Image from "next/image";
import { useReviewAdmission } from "@/lib/hosting/browser-admission";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { CrmSidebarNav } from "@/components/crm-sidebar-nav";
import pvPriceSource from "@/data/pricing/pv-prices.2026-10-15.json";
import pvOptionsSource from "@/data/pricing/pv-options.2026-10-15.json";
import { catalogSeed, type CostCategory, type CostProduct } from "@/data/inventory/catalog";
import { calculateDirectCostBreakdown, calculateNearestResidentialPvMaterialCost, calculateReservedStock, calculateStockInHand, reviewInventoryPriceChange, toCents } from "@/lib/inventory-costs.mjs";
import styles from "./inventory.module.css";

type WorkspaceTab = "inventory" | "extras-addons" | "sale-check" | "stock-levels";
type ExtraAddOnType = "Add-on" | "Extra";
type ExtraAddOnRecord = { id: string; type: ExtraAddOnType; category: string; item: string; detail: string; appliesTo: string; unit: string; approvedValueCents: number | null };
type SaleMaterialLine = { productId: string; quantity: number };
type SubmittedSale = { saleId: string; client: string; siteType: "Residential" | "Commercial"; systemType: string; pvSystemSizeKw: number | null; submitted: string; rep: string; reservationStatus: "Reserved" | "Released"; costStatus: "Estimated" | "Accurate"; lines: SaleMaterialLine[] };

const submittedSales: SubmittedSale[] = [];

const residentialPvMaterialSchedule = Array.from(new Map(
  pvPriceSource.packages
    .filter((item) => item.category === "Residential PV" && item.brand === "Talesun")
    .map((item) => [item.systemSizeKw, { sizeKw: item.systemSizeKw, costCents: item.costs.otherMaterialCostCents }]),
).values()).sort((a, b) => a.sizeKw - b.sizeKw);

const extraAddOnRecords: ExtraAddOnRecord[] = [
  ...pvOptionsSource.panelOptions.flatMap((panel) => panel.brand === "Talesun" ? [] : panel.adjustments.map((adjustment) => ({
    id: `${panel.id}-${adjustment.sizeKw}`,
    type: "Add-on" as const,
    category: "Panel Upgrade",
    item: `${panel.brand} ${panel.wattage} W panel upgrade`,
    detail: `Upgrade value for the ${adjustment.sizeKw} kW package`,
    appliesTo: `${adjustment.sizeKw} kW PV`,
    unit: "system",
    approvedValueCents: adjustment.amountCents,
  }))),
  ...pvOptionsSource.inverterOptions.map((inverter) => ({
    id: inverter.id,
    type: "Add-on" as const,
    category: "Inverter Upgrade",
    item: inverter.label,
    detail: "Approved inverter upgrade from the approved cost source",
    appliesTo: `${inverter.sizeKw} kW inverter`,
    unit: "system",
    approvedValueCents: inverter.amountCents,
  })),
  ...pvOptionsSource.extras.map((item) => ({
    id: item.id,
    type: item.serviceType === "Supply" && (item.category === "EV charger" || item.category === "Gateway") ? "Add-on" as const : "Extra" as const,
    category: item.category,
    item: item.name,
    detail: item.description,
    appliesTo: item.serviceType,
    unit: item.unit,
    approvedValueCents: item.amountCents,
  })),
  { id: "smart-meter-pending", type: "Add-on", category: "Smart Meter", item: "Smart Meter", detail: "Model and approved value are not recorded in the current source", appliesTo: "Supply", unit: "unit", approvedValueCents: null },
  { id: "smoke-alarm-pending", type: "Extra", category: "Electrical Installation", item: "Smoke alarm work", detail: "Installation requirement and approved value are not recorded in the current source", appliesTo: "Install only", unit: "job", approvedValueCents: null },
];

const money = new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const productTypes: (CostCategory | "All Product Types")[] = ["All Product Types", "Panels", "Hybrid Inverters", "Grid Inverters", "Batteries", "Cabinets", "EV Chargers", "Gateways", "Smart Meters", "Racking", "Electricals", "Roofing Material"];
const todayIso = "2026-10-19";
const brandOf = (product: string) => product.split("·")[0].trim();
const displayDate = (value: string) => value ? new Intl.DateTimeFormat("en-AU").format(new Date(`${value}T00:00:00`)) : "Not entered";

export default function InventoryCostPage() {
  const { open: admitSelection, cancel: cancelSelection } = useReviewAdmission();
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("inventory");
  const [products, setProducts] = useState(catalogSeed);
  const [draftProductType, setDraftProductType] = useState<CostCategory | "All Product Types">("All Product Types");
  const [draftBrand, setDraftBrand] = useState("All Brands");
  const [productType, setProductType] = useState<CostCategory | "All Product Types">("All Product Types");
  const [brand, setBrand] = useState("All Brands");
  const [stockProductType, setStockProductType] = useState<CostCategory | "All Product Types">("All Product Types");
  const [extraAddOnType, setExtraAddOnType] = useState<ExtraAddOnType | "All Types">("All Types");
  const [extraAddOnCategory, setExtraAddOnCategory] = useState("All Categories");
  const [activeId, setActiveId] = useState(catalogSeed[0].id);
  const [selectedSaleId, setSelectedSaleId] = useState('');
  const [editId, setEditId] = useState<string | null>(null);

  useEffect(() => {
    const requestedTab = window.location.hash.replace("#", "") as WorkspaceTab;
    if (["inventory", "extras-addons", "sale-check", "stock-levels"].includes(requestedTab)) setActiveTab(requestedTab);
  }, []);
  const [editStep, setEditStep] = useState<1 | 2>(1);
  const [proposedPrice, setProposedPrice] = useState("");
  const [proposedPriceDate, setProposedPriceDate] = useState(todayIso);
  const [proposedActualStock, setProposedActualStock] = useState("");
  const [proposedStockDate, setProposedStockDate] = useState(todayIso);
  const [changeNote, setChangeNote] = useState("");
  const [editError, setEditError] = useState("");

  const reservedByProduct = useMemo(() => calculateReservedStock(submittedSales), []);
  const soldByProduct = useMemo(() => submittedSales.reduce<Record<string, number>>((totals, sale) => {
    if (sale.reservationStatus === "Released") return totals;
    sale.lines.forEach((line) => { totals[line.productId] = (totals[line.productId] ?? 0) + line.quantity; });
    return totals;
  }, {}), []);
  const availableBrands = useMemo(() => ["All Brands", ...Array.from(new Set(products.filter((item) => draftProductType === "All Product Types" || item.category === draftProductType).map((item) => brandOf(item.product)))).sort()], [draftProductType, products]);
  const visible = useMemo(() => products.filter((item) => (productType === "All Product Types" || item.category === productType) && (brand === "All Brands" || brandOf(item.product) === brand)), [brand, productType, products]);
  const activeProduct = products.find((item) => item.id === activeId) ?? products[0];
  const editingProduct = products.find((item) => item.id === editId) ?? null;
  const selectedSale = submittedSales.find((sale) => sale.saleId === selectedSaleId) ?? submittedSales[0];
  const saleLines = (selectedSale?.lines ?? []).map((line) => ({ ...line, product: products.find((item) => item.id === line.productId)! })).filter((line) => line.product);
  const saleCostLines = saleLines.filter((line) => line.product.costCents !== null).map((line) => ({ productId: line.productId, unitCostCents: line.product.costCents, quantity: line.quantity, costGroup: line.product.costGroup }));
  const saleCost = calculateDirectCostBreakdown(saleCostLines);
  const missingSaleCosts = saleLines.filter((line) => line.product.costCents === null).length;
  const pvMaterial = selectedSale?.siteType === "Residential" ? calculateNearestResidentialPvMaterialCost({ systemType: selectedSale.systemType, systemSizeKw: selectedSale.pvSystemSizeKw, schedule: residentialPvMaterialSchedule }) : { costCents: 0, matchedSizeKw: null };
  const otherMaterialCents = saleCost.otherMaterialCents + (pvMaterial?.costCents ?? 0);
  const totalDirectCostCents = saleCost.supplierStockCents + otherMaterialCents;
  const blockedCostCount = missingSaleCosts + (pvMaterial === null ? 1 : 0);
  const stockLevelProducts = products.filter((item) => stockProductType === "All Product Types" || item.category === stockProductType);
  const extraAddOnCategories = useMemo(() => ["All Categories", ...Array.from(new Set(extraAddOnRecords.filter((item) => extraAddOnType === "All Types" || item.type === extraAddOnType).map((item) => item.category))).sort()], [extraAddOnType]);
  const visibleExtraAddOns = extraAddOnRecords.filter((item) => (extraAddOnType === "All Types" || item.type === extraAddOnType) && (extraAddOnCategory === "All Categories" || item.category === extraAddOnCategory));

  const selectTab = (tab: WorkspaceTab) => {
    if (tab === activeTab) {
      cancelSelection();
      return;
    }
    void admitSelection(() => setActiveTab(tab));
  };

  const openEditor = (item: CostProduct) => {
    setActiveId(item.id); setEditId(item.id); setEditStep(1);
    setProposedPrice(item.costCents === null ? "" : (item.costCents / 100).toFixed(2));
    setProposedPriceDate(todayIso);
    setProposedActualStock(item.actualStock === null ? "" : String(item.actualStock));
    setProposedStockDate(todayIso);
    setChangeNote(""); setEditError("");
  };
  const reviewChange = (event: FormEvent) => {
    event.preventDefault();
    if (!editingProduct) return;
    try {
      reviewInventoryPriceChange({ currentCostCents: editingProduct.costCents, proposedCostCents: toCents(proposedPrice), note: changeNote });
      if (!proposedPriceDate) throw new Error("New cost date is required.");
      if (proposedActualStock !== "" && (!Number.isInteger(Number(proposedActualStock)) || Number(proposedActualStock) < 0)) throw new Error("Actual stock must be a whole number or left blank.");
      if (proposedActualStock !== "" && !proposedStockDate) throw new Error("Actual stock count date is required.");
      setEditError(""); setEditStep(2);
    } catch (error) { setEditError(error instanceof Error ? error.message : "Check the proposed values."); }
  };
  const confirmChange = () => {
    if (!editingProduct) return;
    const newCost = toCents(proposedPrice);
    const newActual = proposedActualStock === "" ? null : Number(proposedActualStock);
    const changedOn = displayDate(proposedPriceDate);
    setProducts((current) => current.map((item) => item.id !== editingProduct.id ? item : ({ ...item, costCents: newCost, actualStock: newActual, lastChanged: changedOn, timeline: [{ date: changedOn, label: "Record Updated", detail: `${item.costCents === null ? "No previous cost" : money.format(item.costCents / 100)} → ${money.format(newCost / 100)} effective ${displayDate(proposedPriceDate)} · Actual stock ${newActual ?? "not entered"}${newActual === null ? "" : ` counted ${displayDate(proposedStockDate)}`} · ${changeNote.trim()}`, actor: "Vick · Management" }, ...item.timeline] })));
    setEditId(null); setEditStep(1);
  };

  return <main className={styles.app}>
    <aside className={styles.sidebar}><div className={styles.logo}><Image src="/yello-energy-group-logo.jpg" alt="Yello Energy Group" width={529} height={139} priority /></div><CrmSidebarNav active="inventory" view="management" /></aside>
    <section className={styles.workspace}>
      <header className={styles.topbar}><div><span>COMPANY VIEW</span><strong>Inventory & Material Cost</strong></div><div><span>PRIMARY PURPOSE</span><strong>Stock Reference · Direct Cost · GP</strong></div></header>
      <div className={styles.content}>
        <section data-crm-hero className={`crm-workspace-hero ${styles.hero}`}><div><span>CONTROLLED COST & STOCK REFERENCE</span><h1>Know what we have. Know what the sale needs.</h1><p>Inventory stays separate from the sale material check. Submitted sales reserve stock immediately; management confirms accurate material cost later.</p></div><div className={styles.flow}><b>STOCK FLOW</b><span><i>1</i>Sale Submitted<strong>Reserved · Estimated</strong></span><span><i>2</i>Comms Approval<strong>Confirmed · Accurate</strong></span></div></section>
        <nav className={styles.workspaceTabs} aria-label="Inventory workspace tabs"><button className={activeTab === "inventory" ? styles.activeTab : ""} onClick={() => selectTab("inventory")}>1 · Inventory</button><button className={activeTab === "extras-addons" ? styles.activeTab : ""} onClick={() => selectTab("extras-addons")}>2 · Extras & Add-ons</button><button className={activeTab === "sale-check" ? styles.activeTab : ""} onClick={() => selectTab("sale-check")}>3 · Sale Direct Cost Check</button><button className={activeTab === "stock-levels" ? styles.activeTab : ""} onClick={() => selectTab("stock-levels")}>4 · Stock Levels</button></nav>

        {activeTab === "inventory" && <>
          <section className={styles.register}><header><div><span>INVENTORY</span><h2>Product Inventory</h2></div><form className={styles.inventoryFilters} onSubmit={(event) => { event.preventDefault(); setProductType(draftProductType); setBrand(draftBrand); }}><label><span>Product Type</span><select aria-label="Product Type" value={draftProductType} onChange={(event) => { const nextType = event.target.value as CostCategory | "All Product Types"; setDraftProductType(nextType); setDraftBrand("All Brands"); }}>{productTypes.map((item) => <option key={item}>{item}</option>)}</select></label><label><span>Brand</span><select aria-label="Brand" value={draftBrand} onChange={(event) => setDraftBrand(event.target.value)}>{availableBrands.map((item) => <option key={item}>{item}</option>)}</select></label><button className={styles.submitFilter} type="submit">Submit</button><button type="button" onClick={() => { setDraftProductType("All Product Types"); setDraftBrand("All Brands"); setProductType("All Product Types"); setBrand("All Brands"); }}>Clear</button></form></header><CrmScrollArea className={styles.tableWrap} aria-label="Inventory register"><table className={`crm-front-register ${styles.inventoryTable}`}><thead><tr><th>Product</th><th>Type</th><th>Current Cost</th><th>Actual Stock</th><th>Reserved Stock</th><th>Stock in Hand</th></tr></thead><tbody>{visible.map((item) => { const reserved = reservedByProduct[item.id] ?? 0; const onHand = calculateStockInHand(item.actualStock, reserved); return <tr key={item.id} className={activeId === item.id ? styles.activeRow : ""} onClick={() => void admitSelection(() => openEditor(item))}><td><b>{item.product}</b><small>{item.specification} · {item.supplier}</small></td><td><span className={item.costGroup === "Supplier Stock" ? styles.stockGroup : styles.materialGroup}>{item.category}</span></td><td>{item.costCents === null ? <span className={styles.missing}>Cost required</span> : money.format(item.costCents / 100)}</td><td>{item.actualStock ?? <span className={styles.notEntered}>Not entered</span>}</td><td><strong>{reserved}</strong></td><td className={onHand !== null && onHand < 0 ? styles.negativeStock : ""}>{onHand ?? <span className={styles.notEntered}>—</span>}</td></tr>; })}</tbody></table>{!visible.length && <p className={styles.empty}>No products match this Product Type and Brand.</p>}</CrmScrollArea></section>
          <section className={styles.history}><header><span>PRODUCT TIMELINE</span><h2>{activeProduct.product}</h2><p>Introduced {activeProduct.introduced} · Last changed {activeProduct.lastChanged}</p></header><div>{activeProduct.timeline.map((event, index) => <article key={`${event.date}-${index}`}><i/><time>{event.date}</time><strong>{event.label}</strong><p>{event.detail}</p><small>{event.actor}</small></article>)}</div></section>
        </>}

        {activeTab === "extras-addons" && <section className={styles.extraAddOns}><header><div><span>CONTROLLED SELLING ITEMS</span><h2>Extras &amp; Add-ons</h2><p>Approved source values only. Missing values stay visible and cannot silently enter Direct Cost or GP.</p></div><div className={styles.extraFilters}><label><span>Type</span><select value={extraAddOnType} onChange={(event) => setExtraAddOnType(event.target.value as ExtraAddOnType | "All Types")}><option>All Types</option><option>Add-on</option><option>Extra</option></select></label><label><span>Category</span><select value={extraAddOnCategory} onChange={(event) => setExtraAddOnCategory(event.target.value)}>{extraAddOnCategories.map((category) => <option key={category}>{category}</option>)}</select></label></div></header><div className={styles.classificationRule}><article><b>Add-on</b><span>Supplied equipment or a product upgrade: upgraded panels, upgraded inverters, EV chargers, gateways and smart meters.</span></article><article><b>Extra</b><span>Installation or site work: extra cable runs, panel removal, smoke alarms, access, roofing and labour work.</span></article></div><CrmScrollArea className={styles.tableWrap} aria-label="Extras and add-ons"><table className={`crm-front-register ${styles.extraTable}`}><thead><tr><th>Type</th><th>Item</th><th>Category</th><th>Applies To</th><th>Unit</th><th>Approved Value</th></tr></thead><tbody>{visibleExtraAddOns.map((item) => <tr key={item.id}><td><span className={item.type === "Add-on" ? styles.addOnBadge : styles.extraBadge}>{item.type}</span></td><td><b>{item.item}</b><small>{item.detail}</small></td><td>{item.category}</td><td>{item.appliesTo}</td><td>{item.unit}</td><td>{item.approvedValueCents === null ? <span className={styles.missing}>Value pending</span> : money.format(item.approvedValueCents / 100)}</td></tr>)}</tbody></table></CrmScrollArea><footer className={styles.extraNote}>Working source: {pvOptionsSource.source.sourceVersion}. An Add-on only reserves stock when it maps to a controlled physical inventory item. Extras never alter physical stock.</footer></section>}

        {activeTab === "sale-check" && !selectedSale && <section className={styles.saleCheck}><header><div><h2>Submitted Sale Direct Cost Reference</h2><p>No submitted sales with recorded product lines are available.</p></div></header></section>}{activeTab === "sale-check" && selectedSale && <section className={styles.saleCheck}><header><div><span>SALE DIRECT COST CHECK</span><h2>Submitted Sale Direct Cost Reference</h2><p>Every submitted sale arrives here immediately. Product lines reserve stock; contractor, Extra and Add-on costs complete the Direct Cost check.</p></div><label><span>Select Submitted Sale</span><select value={selectedSaleId} onChange={(event) => { const id = event.target.value; void admitSelection(() => setSelectedSaleId(id)); }}>{submittedSales.map((sale) => <option key={sale.saleId} value={sale.saleId}>{sale.saleId} · {sale.client}</option>)}</select></label></header><div className={styles.saleMeta}><article><span>Client</span><strong>{selectedSale.client}</strong></article><article><span>{CLIENT_TYPE_LABEL}</span><strong>{selectedSale.siteType}</strong></article><article><span>System Type</span><strong>{selectedSale.systemType}</strong></article><article><span>PV System Size</span><strong>{selectedSale.pvSystemSizeKw ? `${selectedSale.pvSystemSizeKw.toFixed(2)} kW` : "Not applicable"}</strong></article><article><span>Rep</span><strong>{selectedSale.rep}</strong></article><article><span>Submitted</span><strong>{selectedSale.submitted}</strong></article><article><span>Reservation</span><strong>{selectedSale.reservationStatus}</strong></article><article><span>Direct Cost</span><strong>{selectedSale.costStatus}</strong></article></div><div className={styles.saleGrid}><CrmScrollArea className={styles.tableWrap} aria-label="Inventory register"><table className="crm-front-register"><thead><tr><th>Product</th><th>Cost Group</th><th>Qty Reserved</th><th>Unit Cost</th><th>Estimated Line Cost</th></tr></thead><tbody>{saleLines.map((line) => <tr key={line.productId}><td><b>{line.product.product}</b><small>{line.product.specification}</small></td><td>{line.product.costGroup}</td><td>{line.quantity}</td><td>{line.product.costCents === null ? <span className={styles.missing}>Cost required</span> : money.format(line.product.costCents / 100)}</td><td>{line.product.costCents === null ? "—" : money.format((line.product.costCents * line.quantity) / 100)}</td></tr>)}{pvMaterial && pvMaterial.costCents > 0 && <tr className={styles.materialAllowance}><td><b>Residential PV Material Allowance</b><small>{selectedSale.pvSystemSizeKw?.toFixed(2)} kW matched to nearest approved {pvMaterial.matchedSizeKw?.toFixed(2)} kW source size</small></td><td>Other Material Cost</td><td>1</td><td>{money.format(pvMaterial.costCents / 100)}</td><td>{money.format(pvMaterial.costCents / 100)}</td></tr>}</tbody></table>{pvMaterial === null && <p className={styles.blockedRule}>No approved residential PV material-cost size is available for {selectedSale.pvSystemSizeKw?.toFixed(2)} kW. Direct Cost and GP remain blocked.</p>}</CrmScrollArea><aside className={styles.dealTotals}><span>SALE DIRECT COST</span><h3>{selectedSale.saleId}</h3><p><b>Supplier Stock</b><strong>{money.format(saleCost.supplierStockCents / 100)}</strong></p><p><b>Other Material Cost</b><strong>{pvMaterial === null ? "Blocked" : money.format(otherMaterialCents / 100)}</strong></p><p><b>Contractor / Electrician</b><strong>Link pending</strong></p><p><b>Selected Extras / Add-ons</b><strong>Link pending</strong></p><footer><span>{selectedSale.costStatus} Direct Cost</span><strong>Pending</strong></footer><em>Accurate Direct Cost and GP remain blocked until contractor and selected Extra/Add-on sale links are complete.</em><small>PV allowance uses the nearest approved residential PV system-size source. Battery-only systems receive no additional material allowance. Estimated is captured at Sale Submission; Accurate is confirmed only at Comms Approval.</small></aside></div></section>}

        {activeTab === "stock-levels" && <section className={styles.stockLevels}><header><div><span>INVENTORY STOCK LEVEL</span><h2>Stock Position by Product</h2><p>Operational stock view. Actual Stock is entered through the protected Inventory record; Reserved and Sold come from submitted-sale product lines.</p></div><label><span>Product Type</span><select value={stockProductType} onChange={(event) => setStockProductType(event.target.value as CostCategory | "All Product Types")}>{productTypes.map((item) => <option key={item}>{item}</option>)}</select></label></header><div className={styles.stockRule}><strong>Stock in Hand = Actual Stock − Reserved Stock</strong><span>Where Actual Stock has not been entered, the system shows Count Needed and does not invent availability.</span></div><CrmScrollArea className={styles.tableWrap} aria-label="Stock levels"><table className={`crm-front-register ${styles.stockLevelTable}`}><thead><tr><th>Product</th><th>Category</th><th>Actual Stock</th><th>Reserved</th><th>Sold</th><th>Stock in Hand</th><th>Stock Status</th></tr></thead><tbody>{stockLevelProducts.map((item) => { const reserved = reservedByProduct[item.id] ?? 0; const sold = soldByProduct[item.id] ?? 0; const inHand = calculateStockInHand(item.actualStock, reserved); return <tr key={item.id}><td><b>{item.product}</b><small>{item.specification}</small></td><td>{item.category}</td><td>{item.actualStock ?? <span className={styles.notEntered}>Not entered</span>}</td><td><strong>{reserved}</strong></td><td>{sold}</td><td className={inHand !== null && inHand < 0 ? styles.negativeStock : ""}>{inHand ?? "—"}</td><td><span className={item.actualStock === null ? styles.countNeeded : inHand !== null && inHand < 0 ? styles.shortStock : styles.availableStock}>{item.actualStock === null ? "Count Needed" : inHand !== null && inHand < 0 ? "Short" : "Available"}</span></td></tr>; })}</tbody></table></CrmScrollArea></section>}
      </div>
    </section>

    {editingProduct && <div className={styles.backdrop} role="dialog" aria-modal="true" aria-label="Edit inventory product"><form className={`${styles.editor} ${styles.sideEditor}`} onSubmit={reviewChange}><header><div><span>PROTECTED PRODUCT EDIT · STEP {editStep} OF 2</span><h2>{editingProduct.product}</h2><p>The approved record stays unchanged until Step 2 is confirmed.</p></div><button type="button" onClick={() => setEditId(null)} aria-label="Close">×</button></header>{editStep === 1 ? <><div className={styles.currentPrice}><span>Current Approved Cost</span><strong>{editingProduct.costCents === null ? "Not entered" : money.format(editingProduct.costCents / 100)}</strong></div><div className={styles.datedFields}><label><span>New Cost</span><div className={styles.moneyInput}><b>$</b><input autoFocus value={proposedPrice} onChange={(event) => setProposedPrice(event.target.value)} inputMode="decimal" placeholder="0.00" /></div></label><label><span>New Cost Date</span><input type="date" value={proposedPriceDate} onChange={(event) => setProposedPriceDate(event.target.value)} /></label><label><span>Actual Stock</span><input value={proposedActualStock} onChange={(event) => setProposedActualStock(event.target.value)} inputMode="numeric" placeholder="Enter counted stock" /></label><label><span>Actual Stock Date</span><input type="date" value={proposedStockDate} onChange={(event) => setProposedStockDate(event.target.value)} /></label></div><div className={styles.reservationReadOnly}><span>Reserved Stock</span><strong>{reservedByProduct[editingProduct.id] ?? 0}</strong><small>Calculated from submitted sales; it is not manually edited here.</small></div><label><span>Source / Reason</span><input value={changeNote} onChange={(event) => setChangeNote(event.target.value)} placeholder="Supplier update, stock count or corrected cost" /></label>{editError && <p className={styles.error}>{editError}</p>}<footer><button type="button" onClick={() => setEditId(null)}>Cancel</button><button type="submit">Review Changes</button></footer></> : <><div className={styles.reviewChange}><article><span>Existing Cost</span><strong>{editingProduct.costCents === null ? "Not entered" : money.format(editingProduct.costCents / 100)}</strong></article><b>→</b><article><span>New Cost</span><strong>{money.format(toCents(proposedPrice) / 100)}</strong></article></div><p className={styles.reason}><b>New Cost Date:</b> {displayDate(proposedPriceDate)}</p><p className={styles.reason}><b>Actual Stock:</b> {proposedActualStock || "Not entered"} · <b>Stock Date:</b> {proposedActualStock ? displayDate(proposedStockDate) : "Not required"} · <b>Reserved:</b> {reservedByProduct[editingProduct.id] ?? 0}</p><p className={styles.reason}><b>Reason:</b> {changeNote}</p><p className={styles.warning}>Confirming updates this product for future direct-cost and GP calculations. Existing submitted-sale estimates remain unchanged.</p><footer><button type="button" onClick={() => setEditStep(1)}>Back</button><button type="button" onClick={confirmChange}>Confirm Product Update</button></footer></>}</form></div>}
  </main>;
}
