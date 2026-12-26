"use client";

import Image from "next/image";
import { useMemo, useState } from "react";
import { CrmSidebarNav } from "@/components/crm-sidebar-nav";
import styles from "./rep-database.module.css";

type DocumentLink = { label: string; url: string };
type Product = { category: string; brand: string; product: string; model: string; cecName: string; cecExpiry: string; warranty: string; documents: DocumentLink[] };

const drive = (id: string) => `https://drive.google.com/file/d/${id}/view`;
const products: Product[] = [
  { category:"EV Chargers", brand:"GoodWe", product:"EV Charger", model:"HCA G2 Series", cecName:"Awaiting verified CEC data", cecExpiry:"Pending", warranty:"3 years", documents:[{label:"Datasheet",url:drive("187BLBlNZk3LktPRHLgXA4PBNAV0Rmh_J")},{label:"Installation manual",url:drive("1ZwPd_43KTin6FOeTIRvufiRjH78Dguxa")},{label:"Warranty",url:drive("1_cTQT6bH4K0FI-7zsH4m2_Z2_yDKKQdr")}] },
  { category:"EV Chargers", brand:"FoxESS", product:"EV Charger", model:"AEB Series", cecName:"Awaiting verified CEC data", cecExpiry:"Pending", warranty:"3 years", documents:[{label:"Datasheet",url:drive("1TlPafXG60Z0bJjp0zT6Lbr82lKvuikNg")},{label:"Installation manual",url:drive("1xMvcfSHa9W7FU-tYPOpmwVk5IZdMa3f5")},{label:"Warranty",url:drive("1_cTQT6bH4K0FI-7zsH4m2_Z2_yDKKQdr")}] },
  { category:"Sigenergy Document Cross-check", brand:"Sigenergy", product:"SigenStor", model:"Energy Controller + Battery", cecName:"Awaiting verified CEC data", cecExpiry:"Pending", warranty:"10 years", documents:[{label:"Warranty",url:drive("1lAK52EvkEc_sVeQJlIEkjlEanv-CRANu")},{label:"Extended warranty",url:drive("1WkX_Xp5kmOV762GItJVtGT7SwMJ5NrfY")}] },
  { category:"Racking System", brand:"Antai", product:"Racking", model:"Tin / Tile / Tilt", cecName:"Not applicable", cecExpiry:"Not applicable", warranty:"25 years", documents:[{label:"Datasheet",url:drive("1vwHDYBNvjdeuQDMrXk4pWCMHpH7Hayyr")},{label:"Tile manual",url:drive("1_wb9__87cpTR4GHYEtmEYhJWVqFeGcCZ")},{label:"Warranty",url:drive("17qPHtswZBCWFZFGsGhg3as_nG363Au9i")}] },
  { category:"Racking System", brand:"Titan", product:"Racking", model:"Tin / Tile", cecName:"Not applicable", cecExpiry:"Not applicable", warranty:"Verification pending", documents:[{label:"Datasheet",url:drive("1qhSzaDyPJbeVwy3pEXuaarfa5_cLTHsM")},{label:"Installation manual",url:drive("1ngX5xcJ3eGKQ-TjQfrs1Wp2_fS0ueIgU")},{label:"Warranty",url:drive("1ROmj3bwOR0tvMm4MIqunvKG6qCYh3Dqx")}] },
  { category:"Hybrid Inverters", brand:"GoodWe", product:"Hybrid Inverter", model:"ESA 3-10kW 1P", cecName:"Awaiting verified CEC data", cecExpiry:"Pending", warranty:"Model-dependent: verify linked policy", documents:[{label:"Datasheet",url:drive("1nvmRzZ-CBXnqozY0vMUPLtvlV2CVh8X8")},{label:"User manual",url:drive("1pvbgvrfy7KVvcbiICxBlrJMKDCB72NPe")},{label:"Warranty",url:drive("10j_rgaTgGC7zIzdbYpJD_xxnUYYpBCvJ")}] },
  { category:"Hybrid Inverters", brand:"FoxESS", product:"Hybrid Inverter", model:"KH / KA 7-10.5kW", cecName:"Awaiting verified CEC data", cecExpiry:"Pending", warranty:"10 years", documents:[{label:"Datasheet",url:drive("1rWHmPuqrlZpBQd-nzAwf2R2C7TXe8yXW")},{label:"User manual",url:drive("1uR7MBNvSRUBU_nJ8qgEhqHABKcxaMdqO")},{label:"Warranty",url:drive("1vPfNL1_wNubsJayk73m3t65Uv-rCH2zM")}] },
  { category:"Grid Tied Inverters", brand:"Solplanet", product:"Grid-tied Inverter", model:"ASW S-G2 3-6kW", cecName:"Awaiting verified CEC data", cecExpiry:"Pending", warranty:"10 years", documents:[{label:"Datasheet",url:drive("1Z7wu-a2Pfky_jwfhUa3rSUm-piieu1vr")},{label:"User manual",url:drive("1XdKV70KITY2h90w3PVr8K-enRcWEesxn")},{label:"Warranty",url:drive("1ib65w9jv0-OrVPV84Eg67kNcqc46uOik")}] },
  { category:"C&I Battery", brand:"GoodWe", product:"Cabinet Storage", model:"ESA 125kW / 261kWh", cecName:"Awaiting verified CEC data", cecExpiry:"Pending", warranty:"5-year product / 10-year performance", documents:[{label:"Datasheet",url:drive("1EUb0CK3VXLkmTkAGin3Fu550n3UjdgwO")},{label:"User manual",url:drive("1_KlkRzDTtDGb3aHZ6_vb4zzkYVGVEFBQ")},{label:"Warranty",url:drive("1-fu5RXzilhEvTsIoLr9Gg7kMKnr7kevG")}] },
  { category:"Battery", brand:"FoxESS", product:"Battery", model:"EQ4800", cecName:"Awaiting verified CEC data", cecExpiry:"Pending", warranty:"10 years", documents:[{label:"Datasheet",url:drive("1U6L5ggvEun3i8vXjWIrhI48HJk4kKI0X")},{label:"Warranty",url:drive("1tGSnxXbsv0m83Bqt_R8pDhZo9GzaVaI9")}] },
  { category:"Solar Panels", brand:"JA Solar", product:"Solar Panel", model:"475W", cecName:"Awaiting verified CEC data", cecExpiry:"Pending", warranty:"Verification pending", documents:[{label:"Datasheet",url:drive("1IKzSlKMWsR4I-yGG6t5nPAbzR9QsKwOP")},{label:"Installation manual",url:drive("17GkbqwePMEAwX6dbK0-I78Fg96O5Muoh")},{label:"Warranty rider",url:drive("1KeTzfAnPdbBMeJTEmOCstIYxrmLala0o")}] },
  { category:"Solar Panels", brand:"AE Solar", product:"Solar Panel", model:"440W Bifacial", cecName:"Awaiting verified CEC data", cecExpiry:"Pending", warranty:"30-year product and performance", documents:[{label:"Datasheet",url:drive("1NG2J_JYpkqa4BM0Uayrxm3-H3BE_ygGJ")},{label:"Installation manual",url:drive("13OxslUAsxcjNuIOMiAKGFSMVE3lJQW67")},{label:"Warranty",url:drive("1XSkBa4GTBWHIsqfUggzPJBhlO6j2R-0h")}] },
];

const categories = ["All", "EV Chargers", "Sigenergy Document Cross-check", "Racking System", "Hybrid Inverters", "Grid Tied Inverters", "Company Documents", "C&I Battery", "Battery", "Solar Panels"];

export default function RepDatabase() {
  const [tab,setTab] = useState<"library"|"alerts">("library");
  const [query,setQuery] = useState("");
  const [category,setCategory] = useState("All");
  const filtered = useMemo(() => products.filter((p) => (category === "All" || p.category === category) && `${p.brand} ${p.product} ${p.model} ${p.cecName}`.toLowerCase().includes(query.toLowerCase())),[query,category]);
  return <main className={styles.app}>
    <aside className={styles.sidebar}><div className={styles.logo}><Image src="/yello-energy-group-logo.jpg" alt="Yello Energy Group" width={529} height={139} priority /></div><CrmSidebarNav active="rep-database" view="rep" /></aside>
    <section className={styles.workspace}>
      <header className={styles.topbar}><div><span>REP DATABASE</span><strong>One approved source for every product document.</strong></div><a href="https://drive.google.com/drive/folders/1ccZKRGb11hylCwTGOCQ4cR3SGm0lnEfN" target="_blank" rel="noreferrer">Open source folder ↗</a></header>
      <div className={styles.content}>
        <section data-crm-hero className={`crm-workspace-hero ${styles.hero}`}><span>PRODUCT KNOWLEDGE</span><h1>Find the right file before the client asks.</h1><p>Canonical documents are linked once and reused in proposals. Expiry data remains blocked until verified CEC records are supplied.</p></section>
        <nav className={styles.tabs}><button className={tab === "library" ? styles.active : ""} onClick={()=>setTab("library")}>Product Library</button><button className={tab === "alerts" ? styles.active : ""} onClick={()=>setTab("alerts")}>Product Alerts <b>Pending CEC data</b></button></nav>
        {tab === "library" ? <>
          <section className={styles.filters}><label>Search<input value={query} onChange={(e)=>setQuery(e.target.value)} placeholder="Brand, model or product" /></label><label>Category<select value={category} onChange={(e)=>setCategory(e.target.value)}>{categories.map((item)=><option key={item}>{item}</option>)}</select></label><button onClick={()=>{setQuery("");setCategory("All")}}>Clear</button></section>
          <p className={styles.result}>{filtered.length} product records shown</p>
          <section className={styles.grid}>{filtered.map((p)=><article key={`${p.brand}-${p.model}`} className={styles.card}><div className={styles.cardHead}><span>{p.category}</span><b>{p.brand}</b></div><h2>{p.model}</h2><p>{p.product}</p><dl><div><dt>Manufacturer CEC name</dt><dd>{p.cecName}</dd></div><div><dt>CEC expiry</dt><dd className={p.cecExpiry === "Pending" ? styles.pending : ""}>{p.cecExpiry}</dd></div><div><dt>Warranty</dt><dd>{p.warranty}</dd></div></dl><div className={styles.links}>{p.documents.map((d)=><a key={d.label} href={d.url} target="_blank" rel="noreferrer">{d.label} ↗</a>)}</div></article>)}</section>
        </> : <section className={styles.alertPanel}><span>60-DAY CEC WATCH</span><h2>No false alerts.</h2><p>The alert engine is ready, but it will not label a product expiring until a verified CEC expiry date is entered. Once loaded, products within 60 days will appear here for sell-through and purchasing action.</p><div><b>Alert actions</b><ul><li>Stop or review new purchasing.</li><li>Prioritise approved remaining stock.</li><li>Warn proposals where the installation date may pass expiry.</li></ul></div></section>}
      </div>
    </section>
  </main>;
}
