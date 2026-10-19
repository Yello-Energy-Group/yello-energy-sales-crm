"use client";

import Image from "next/image";
import { useMemo, useState } from "react";
import { CrmSidebarNav } from "@/components/crm-sidebar-nav";
import pvPriceSource from "@/data/pricing/pv-prices.2026-10-15.json";
import styles from "./contractors.module.css";

const money = new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD", minimumFractionDigits: 2 });

export default function ContractorsPage() {
  const markets = ["All Markets", ...Array.from(new Set(pvPriceSource.packages.map((item) => item.category)))];
  const [market, setMarket] = useState("All Markets");
  const [systemSize, setSystemSize] = useState("All Sizes");
  const sizes = Array.from(new Set(pvPriceSource.packages.map((item) => item.systemSizeKw))).sort((a, b) => a - b);
  const rows = useMemo(() => pvPriceSource.packages.filter((item) => (market === "All Markets" || item.category === market) && (systemSize === "All Sizes" || item.systemSizeKw === Number(systemSize))), [market, systemSize]);

  return <main className={styles.app}>
    <aside className={styles.sidebar}><div className={styles.logo}><Image src="/yello-energy-group-logo.jpg" alt="Yello Energy Group" width={529} height={139} priority /></div><CrmSidebarNav active="contractors" view="management" /></aside>
    <section className={styles.workspace}>
      <header className={styles.topbar}><div><span>MANAGEMENT CRM</span><strong>Contractors &amp; Electricians</strong></div><div><span>SOURCE STATUS</span><strong>Working rates · review stage</strong></div></header>
      <div className={styles.content}>
        <section className={styles.hero}><span>DIRECT LABOUR COST</span><h1>Know the labour cost before GP.</h1><p>This register keeps contractor and electrician costs separate from employees, stock and Extras. Current values come from the controlled PV pricing source and remain reviewable.</p></section>
        <section className={styles.register}>
          <header><div><span>CONTRACTOR COST REGISTER</span><h2>Electrician &amp; Technician Rates</h2><p>These are source package costs, not employee payroll records.</p></div><div className={styles.filters}><label><span>Market</span><select value={market} onChange={(event) => setMarket(event.target.value)}>{markets.map((item) => <option key={item}>{item}</option>)}</select></label><label><span>System Size</span><select value={systemSize} onChange={(event) => setSystemSize(event.target.value)}><option>All Sizes</option>{sizes.map((item) => <option key={item} value={item}>{item} kW</option>)}</select></label><button onClick={() => { setMarket("All Markets"); setSystemSize("All Sizes"); }}>Clear</button></div></header>
          <div className={styles.rule}><b>Direct Cost source only</b><span>Missing contractor inputs must block accurate GP; the system must never invent a labour rate.</span></div>
          <div className={styles.tableWrap}><table><thead><tr><th>Market</th><th>System Size</th><th>Configuration</th><th>Electrician Cost</th><th>Technician Days</th><th>Technician Cost</th><th>Total Site Cost</th><th>Status</th></tr></thead><tbody>{rows.map((item) => <tr key={item.id}><td>{item.category}</td><td><b>{item.systemSizeKw} kW</b></td><td>{item.brand} panels · {item.inverterBrand} {item.inverterSize}</td><td>{money.format(item.costs.electricianCostCents / 100)}</td><td>{item.costs.technicianDays}</td><td>{money.format(item.costs.technicianCostCents / 100)}</td><td><strong>{money.format(item.costs.siteCostCents / 100)}</strong></td><td><span className={styles.status}>{item.status}</span></td></tr>)}</tbody></table></div>
          <footer>Source: {pvPriceSource.source.sourceVersion}. A protected editing and approval flow will be added after the contractor rules are reviewed.</footer>
        </section>
      </div>
    </section>
  </main>;
}
