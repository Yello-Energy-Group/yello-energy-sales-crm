"use client";

import { useState } from "react";
import { CalculatorShell } from "@/components/calculator-shell";
import { brighteVcfEffectiveDate, brighteVcfRate, brighteVcfTerms, estimateBrighteVcf } from "@/lib/brighte-vcf";
import styles from "./finance-calculator.module.css";

const money = new Intl.NumberFormat("en-AU", { style:"currency", currency:"AUD" });
const providers = [
  { id:"plenti", label:"Plenti Finance" },
  { id:"nsw", label:"NSW Interest-Free" },
  { id:"energy-ease", label:"Energy Ease Finance" },
  { id:"brighte", label:"Brighte Finance" },
] as const;

const criteriaProviders = ["Plenti", "Brighte", "Energy Ease", "NSW Interest Free"];

export default function FinanceCalculator({ initialProvider, initialSection }: { initialProvider: string; initialSection: string }) {
  const section = initialSection === "criteria" ? "criteria" : "vendors";
  const provider = providers.some((item)=>item.id===initialProvider) ? initialProvider : "plenti";
  const [sale,setSale] = useState(10000);
  const [term,setTerm] = useState(36);
  const [rate,setRate] = useState(0);
  const [establishment,setEstablishment] = useState(0);
  const [monthlyFee,setMonthlyFee] = useState(0);
  const [plentiTab,setPlentiTab] = useState<"calculator"|"terms">("calculator");
  const merchantFee = sale * rate / 100;
  const total = sale + merchantFee + establishment + monthlyFee * term;
  const monthly = term ? total / term : 0;
  const nswMonthly = sale / 120;

  if (section === "criteria") return <CalculatorShell active="finance-calculator" financeSection="criteria" title="Finance Approval Criteria" eyebrow="LENDING REQUIREMENTS" description="Keep each lender's approved eligibility, evidence and application requirements in one controlled place." view="rep">
    <section className={styles.criteriaPanel}>
      <header><span className={styles.kicker}>FINANCE APPROVAL CRITERIA</span><h2>Provider lending criteria</h2><p>Only management-approved lender information will appear here. Missing criteria remains visible and cannot be guessed by the rep.</p></header>
      <div className={styles.criteriaGrid}>{criteriaProviders.map((name)=><article key={name}><span>PROVIDER</span><h3>{name}</h3><dl><div><dt>Eligibility</dt><dd>Awaiting approved criteria</dd></div><div><dt>Required documents</dt><dd>Awaiting approved checklist</dd></div><div><dt>Approval conditions</dt><dd>Awaiting lender confirmation</dd></div></dl><button disabled>Application link pending</button></article>)}</div>
    </section>
  </CalculatorShell>;

  return <CalculatorShell active="finance-calculator" financeSection="vendors" title="Vendor Calculators" eyebrow="FINANCE WORKSPACE" description="Choose the correct finance provider, explain the repayment clearly and never use an unapproved rate or lending rule." view="rep">
    <nav className={styles.providerTabs} aria-label="Vendor calculators">{providers.map((p)=><a key={p.id} href={`/finance-calculator?section=vendors&provider=${p.id}`} className={provider===p.id?styles.active:""}>{p.label}</a>)}</nav>
    {provider === "plenti" && <>
      <div className={styles.subtabs}><button className={plentiTab==="calculator"?styles.active:""} onClick={()=>setPlentiTab("calculator")}>Calculator</button><button className={plentiTab==="terms"?styles.active:""} onClick={()=>setPlentiTab("terms")}>Terms & Conditions</button></div>
      {plentiTab === "calculator" ? <section className={styles.calcGrid}>
        <div className={styles.panel}><span className={styles.kicker}>PLENTI INPUTS</span><h2>Build the financed amount</h2><div className={styles.warning}>Draft configuration — enter the current approved provider rate and fees before quoting.</div>
          <label>Cash sale price ($)<input type="number" min="0" value={sale} onChange={(e)=>setSale(+e.target.value)} /></label>
          <label>Term (months)<select value={term} onChange={(e)=>setTerm(+e.target.value)}>{[12,24,36,48,60,72,84,120].map((n)=><option key={n}>{n}</option>)}</select></label>
          <label>Approved merchant rate (%)<input type="number" min="0" step="0.01" value={rate} onChange={(e)=>setRate(+e.target.value)} /></label>
          <div className={styles.two}><label>One-time fee ($)<input type="number" min="0" step="0.01" value={establishment} onChange={(e)=>setEstablishment(+e.target.value)} /></label><label>Monthly account fee ($)<input type="number" min="0" step="0.01" value={monthlyFee} onChange={(e)=>setMonthlyFee(+e.target.value)} /></label></div>
        </div>
        <div className={styles.output}><span>CLIENT REPAYMENT GUIDE</span><strong>{money.format(monthly)}</strong><small>per month for {term} months</small><dl><div><dt>Sale price</dt><dd>{money.format(sale)}</dd></div><div><dt>Merchant fee</dt><dd>{money.format(merchantFee)}</dd></div><div><dt>Account fees</dt><dd>{money.format(establishment + monthlyFee * term)}</dd></div><div><dt>Total financed amount</dt><dd>{money.format(total)}</dd></div></dl><button disabled>Application link — awaiting approved URL</button></div>
      </section> : <ProviderInformation name="Plenti" />}
    </>}
    {provider === "nsw" && <section className={styles.calcGrid}><div className={styles.panel}><span className={styles.kicker}>NSW INTEREST FREE</span><h2>Fixed 10-year guide</h2><p className={styles.note}>Approved calculation rule: the eligible loan amount is divided by 120 monthly repayments.</p><label>Eligible loan amount ($)<input type="number" min="0" value={sale} onChange={(e)=>setSale(+e.target.value)} /></label></div><div className={styles.output}><span>MONTHLY REPAYMENT</span><strong>{money.format(nswMonthly)}</strong><small>per month for 120 months</small><dl><div><dt>Loan amount</dt><dd>{money.format(sale)}</dd></div><div><dt>Term</dt><dd>10 years</dd></div><div><dt>Repayments</dt><dd>120 monthly</dd></div></dl><button disabled>Application link — awaiting approved URL</button></div></section>}
    {provider === "energy-ease" && <ProviderInformation name="Energy Ease Finance" />}
    {provider === "brighte" && <BrighteVendorFee />}
  </CalculatorShell>;
}

const sydneyDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Australia/Sydney", year: "numeric", month: "2-digit", day: "2-digit",
});

function BrighteVendorFee() {
  const [amount, setAmount] = useState("");
  const [months, setMonths] = useState(36);
  const [date, setDate] = useState(() => sydneyDate.format(new Date()));
  const rate = brighteVcfRate(months, date);
  const fee = rate === null ? null : estimateBrighteVcf(amount, rate);

  return <section className={styles.calcGrid} aria-label="Brighte vendor fee calculator">
    <div className={styles.panel}>
      <h2>Brighte vendor fee</h2>
      <p className={styles.note}>Yello Energy Group VCF schedule effective 4 January 2027 (Sydney). Use an estimate date on or after 4 January to preview the new rates.</p>
      <label>Amount the vendor fee applies to ($)
        <input type="number" min="0.01" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} />
      </label>
      <label>Estimate date
        <input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
      </label>
      <label>Term (months)
        <select value={months} onChange={(event) => setMonths(Number(event.target.value))}>
          {brighteVcfTerms.map((term) => <option key={term.months} value={term.months}>{term.months} months · {term.basisPoints === null ? "Rate pending" : `${(term.basisPoints / 100).toFixed(2)}%`}</option>)}
        </select>
      </label>
    </div>
    <div className={styles.output} aria-live="polite">
      <span>ESTIMATED VENDOR CONTRIBUTION FEE</span>
      <strong>{fee === null ? "—" : money.format(fee)}</strong>
      <small>{!date ? "Choose an estimate date."
        : date < brighteVcfEffectiveDate ? "No approved rate is recorded before 4 January 2027."
        : rate === null ? "The rate for this term is pending."
        : fee === null ? "Enter a positive amount in dollars and cents."
        : "Vendor fee estimate. Customer repayments are calculated separately by Brighte."}</small>
      <dl>
        <div><dt>Term</dt><dd>{months} months</dd></div>
        <div><dt>Vendor contribution rate</dt><dd>{rate === null ? "Unavailable" : `${(rate / 100).toFixed(2)}%`}</dd></div>
      </dl>
    </div>
  </section>;
}

function ProviderInformation({ name }: { name:string }) {
  return <section className={styles.info}><span>VENDOR CALCULATOR</span><h2>{name}</h2><div className={styles.infoGrid}><article><b>Calculator inputs</b><p>Awaiting the approved provider rate, fees and repayment method. No estimate will be generated from guessed inputs.</p></article><article><b>Application</b><p>The application link will be enabled only after the official partner URL is confirmed.</p><button disabled>Application link pending</button></article><article><b>Terms & conditions</b><p>Awaiting the approved current provider terms. Version and effective date will be recorded.</p></article></div></section>;
}
