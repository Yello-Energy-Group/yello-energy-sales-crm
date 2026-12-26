"use client";

import { CrmScrollArea } from "@/components/crm-scroll-area";
import Image from "next/image";
import { useMemo, useState } from "react";
import { CrmSidebarNav } from "@/components/crm-sidebar-nav";
import source from "@/data/pricing/pv-options.2026-10-15.json";
import styles from "./extras-addons.module.css";

const money = new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD", minimumFractionDigits: 2 });

export default function ExtrasAddOnsPage() {
  const [category, setCategory] = useState("All Categories");
  const categories = useMemo(() => ["All Categories", ...Array.from(new Set(source.extras.map((item) => item.category))).sort()], []);
  const items = source.extras.filter((item) => category === "All Categories" || item.category === category);

  return <main className={styles.app}>
    <aside className={styles.sidebar}><div className={styles.logo}><Image src="/yello-energy-group-logo.jpg" alt="Yello Energy Group" width={529} height={139} priority /></div><CrmSidebarNav active="extras-addons" view="management" /></aside>
    <section className={styles.workspace}>
      <header className={styles.topbar}><div><span>COMPANY VIEW</span><strong>Extras & Add-ons</strong></div><div><span>PRIMARY PURPOSE</span><strong>Controlled Charges · Direct Cost · GP</strong></div></header>
      <div className={styles.content}>
        <section data-crm-hero className={`crm-workspace-hero ${styles.hero}`}><span>SEPARATE COST WORKSPACE</span><h1>Keep every extra visible.</h1><p>Extras and add-ons stay separate from physical Inventory. They feed the sale, direct cost and GP without corrupting stock quantities.</p></section>
        <section className={styles.rules}><article><b>Charged</b><span>Adds the approved charge to the client sale.</span></article><article><b>Included</b><span>No client charge. Its controlled cost still reduces GP.</span></article><article><b>Comms</b><span>Extras and add-ons are excluded from the rep Comms base.</span></article></section>
        <section className={styles.register}><header><div><span>CONTROLLED SOURCE REGISTER</span><h2>Extras & Add-ons</h2><p>Values come from approved pricing. Editing and approval controls will be completed in this dedicated workspace.</p></div><label><span>Category</span><select value={category} onChange={(event) => setCategory(event.target.value)}>{categories.map((item) => <option key={item}>{item}</option>)}</select></label></header><CrmScrollArea className={styles.tableWrap} aria-label="Extras and add-ons"><table><thead><tr><th>Extra / Add-on</th><th>Category</th><th>Service Type</th><th>Measure</th><th>Approved Charge</th></tr></thead><tbody>{items.map((item) => <tr key={item.id}><td><b>{item.name}</b><small>{item.description}</small></td><td>{item.category}</td><td>{item.serviceType}</td><td>{item.unit}</td><td><strong>{money.format(item.amountCents / 100)}</strong></td></tr>)}</tbody></table></CrmScrollArea></section>
      </div>
    </section>
  </main>;
}
