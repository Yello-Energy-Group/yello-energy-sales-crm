import Image from "next/image";
import Link from "@/components/review-link";
import styles from "./report-preview.module.css";

const clientDetails = [
  ["Name", "Aarav Sharma"],
  ["Location", "21 Harbour Street, Parramatta NSW"],
  ["NMI", "Required from Client Profile"],
  ["Grid Provider", "Required from Client Profile"],
  ["Phase Type", "One - Phase"],
  ["Height", "Single"],
];

const evidence = [
  ["Electricity Bill", "Required", "missing"],
  ["Interval Data", "Not uploaded", "pending"],
  ["Meter Board", "Not uploaded", "pending"],
  ["Site Plans", "Not uploaded", "pending"],
];

export default function AssessmentReportPreview() {
  return <main className={styles.page}>
    <nav className={styles.previewBar}><div><strong>REPORT IMAGE PREVIEW</strong><span>Image 1 of 10 · Client & Site Summary</span></div><Link href="/deals">← Return to Assessment</Link></nav>
    <article className={styles.report} aria-label="Client assessment report image preview">
      <header className={styles.header}><div className={styles.logo}><Image src="/yello-energy-group-logo.jpg" alt="Yello Energy Group" width={529} height={139} priority /></div><div className={styles.title}><span>RESIDENTIAL ENERGY ASSESSMENT</span><h1>Client & Site Summary</h1><p>Assessment evidence and current readiness at a glance.</p></div><div className={styles.status}><span>ASSESSMENT STATUS</span><strong>INPUTS REQUIRED</strong><small>Generated 02/11/2026</small></div></header>
      <section className={styles.identity}><div><span>CLIENT</span><strong>Aarav Sharma</strong><small>YEG-D-1048 · Residential</small></div><div><span>PROPOSED SYSTEM</span><strong>PV + Battery</strong><small>Final configuration not selected</small></div><div><span>SITE</span><strong>Parramatta NSW 2150</strong><small>One Deal · One Site / Project</small></div></section>
      <section className={styles.bodyGrid}><div className={styles.details}><header><span>01 · CLIENT DETAILS</span><h2>Information used for this assessment</h2></header><div className={styles.detailGrid}>{clientDetails.map(([label, value]) => <div key={label} className={value.startsWith("Required") ? styles.missingValue : ""}><span>{label}</span><strong>{value}</strong></div>)}</div></div><aside className={styles.readiness}><header><span>ASSESSMENT READINESS</span><strong>2 OF 6</strong></header><div className={styles.progress}><i /></div><p>Client identity and basic site details are available. Savings and usage results remain blocked until the required energy evidence is verified.</p><ul><li>Do not quote savings yet</li><li>Do not calculate payback yet</li><li>Complete missing evidence first</li></ul></aside></section>
      <section className={styles.evidence}><header><span>02 · DATA UPLOAD</span><h2>Evidence supporting the assessment</h2></header><div>{evidence.map(([name, state, tone]) => <article key={name} className={tone === "missing" ? styles.required : ""}><span>{name}</span><strong>{state}</strong><small>{tone === "missing" ? "Blocks financial modelling" : "Add when available"}</small></article>)}</div></section>
      <section className={styles.resultGate}><div><span>03 · USAGE & FINANCIAL RESULTS</span><h2>Results intentionally withheld</h2><p>No annual bill, energy usage, solar generation, savings or payback figures have been produced because the source bill and required Client Profile fields are incomplete.</p></div><strong>FAIL-SAFE ACTIVE</strong></section>
      <section className={styles.assumptions}><article><span>Electricity Inflation</span><strong>4.0% yearly</strong></article><article><span>Panel Degradation</span><strong>1.0% year 1</strong><small>0.4% yearly thereafter</small></article><article><span>Overflow Export Credit</span><strong>$0.04 / kWh</strong></article><article><span>Projection Periods</span><strong>10 & 20 years</strong></article></section>
      <footer className={styles.disclaimer}><strong>RESIDENTIAL REPORT DISCLAIMER</strong><p>Indicative residential assessment only. Results will be based on the verified bill, available interval data, tariff and site inputs recorded for this assessment. Household behaviour, appliances, tariffs, weather, shading, system operation, export limits and final design may materially change bills, savings and payback. No saving, bill amount or payback period is guaranteed.</p><span>Preview image · not approved for client issue until all required inputs are verified.</span></footer>
    </article>
  </main>;
}
