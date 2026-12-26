"use client";

import { CrmScrollArea } from "@/components/crm-scroll-area";
import Image from "next/image";
import { useMemo, useState } from "react";
import { CrmSidebarNav } from "@/components/crm-sidebar-nav";
import pvPriceSource from "@/data/pricing/pv-prices.2026-10-15.json";
import { calculateDirectLabourCostCents, calculateElectricianDays, calculateTechnicianDayRateCents, ELECTRICIAN_DAY_RATE_CENTS } from "@/lib/direct-labour-costs.mjs";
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
      <header className={styles.topbar}><div><span>DIRECT COST</span><strong>Direct Labour Cost</strong></div><div><span>SOURCE STATUS</span><strong>Working rates · review stage</strong></div></header>
      <div className={styles.content}>
        <section data-crm-hero className={`crm-workspace-hero ${styles.hero}`}><span>DIRECT LABOUR COST</span><h1>Every labour day counted before GP.</h1><p>Internal technician employees and external electricians remain separate source costs. Both feed the deal's Direct Cost according to the approved number of days for the selected system size.</p></section>
        <section className={styles.register}>
          <header><div><span>LABOUR COST REGISTER</span><h2>Electrician &amp; Employee Technician Cost</h2><p>Electrician day rate: {money.format(ELECTRICIAN_DAY_RATE_CENTS / 100)}. Internal technician team: Anil, Vinus and Kush.</p></div><div className={styles.filters}><label><span>Market</span><select value={market} onChange={(event) => setMarket(event.target.value)}>{markets.map((item) => <option key={item}>{item}</option>)}</select></label><label><span>System Size</span><select value={systemSize} onChange={(event) => setSystemSize(event.target.value)}><option>All Sizes</option>{sizes.map((item) => <option key={item} value={item}>{item} kW</option>)}</select></label><button onClick={() => { setMarket("All Markets"); setSystemSize("All Sizes"); }}>Clear</button></div></header>
          <div className={styles.rule}><b>Days × approved rate</b><span>Electrician days are the source Electrician Cost divided by the approved $700 day rate. Technician Cost is the internal employee-team Direct Cost. Missing or unreconciled labour inputs block accurate GP.</span></div>
          <CrmScrollArea className={styles.tableWrap} aria-label="Contractor prices"><table><thead><tr><th>Market</th><th>System Size</th><th>Configuration</th><th>Electrician Days</th><th>Electrician Day Rate</th><th>Electrician Cost</th><th>Technician Days</th><th>Employee Team Day Cost</th><th>Technician Cost</th><th>Direct Labour Cost</th><th>Status</th></tr></thead><tbody>{rows.map((item) => { const electricianDays = calculateElectricianDays(item.costs.electricianCostCents); const technicianDayRateCents = calculateTechnicianDayRateCents(item.costs.technicianDays, item.costs.technicianCostCents); const directLabourCostCents = calculateDirectLabourCostCents(item.costs); return <tr key={item.id}><td>{item.category}</td><td><b>{item.systemSizeKw} kW</b></td><td>{item.brand} panels · {item.inverterBrand} {item.inverterSize}</td><td>{electricianDays}</td><td>{money.format(ELECTRICIAN_DAY_RATE_CENTS / 100)}</td><td>{money.format(item.costs.electricianCostCents / 100)}</td><td>{item.costs.technicianDays}</td><td>{money.format(technicianDayRateCents / 100)}</td><td>{money.format(item.costs.technicianCostCents / 100)}</td><td><strong>{money.format(directLabourCostCents / 100)}</strong></td><td><span className={styles.status}>{item.status}</span></td></tr>; })}</tbody></table></CrmScrollArea>
          <footer>Labour stays separate from hardware inventory and joins the deal only inside the combined Direct Cost and GP calculation.</footer>
        </section>
      </div>
    </section>
  </main>;
}
