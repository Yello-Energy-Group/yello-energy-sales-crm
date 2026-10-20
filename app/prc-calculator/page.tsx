"use client";

import { useState } from "react";
import { CalculatorShell } from "@/components/calculator-shell";
import { calculateBess2PlanningEstimate, calculateBess4PlanningEstimate, PRC_PLANNING_RATE } from "@/lib/rebate-calculations.mjs";
import styles from "../calculators/calculators.module.css";
import layout from "./prc-calculator.module.css";

const money = new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD", maximumFractionDigits: 0 });
type Activity = "bess1" | "bess2" | "bess3" | "bess4" | "bess5";

const activityLabels: Record<Activity, string> = {
  bess1: "BESS1 — Battery installation",
  bess2: "BESS2 — VPP onboarding",
  bess3: "BESS3 — Apartment battery",
  bess4: "BESS4 — Small and medium business",
  bess5: "BESS5 — Commercial and industrial",
};

export default function PrcCalculatorPage() {
  const [activity, setActivity] = useState<Activity>("bess4");
  const [implementationDate, setImplementationDate] = useState("2026-10-20");
  const [nominalKwh, setNominalKwh] = useState("96");
  const [inverterKw, setInverterKw] = useState("20");
  const [newPv, setNewPv] = useState(true);
  const [newPvKw, setNewPvKw] = useState("25");
  const [network, setNetwork] = useState("Endeavour Energy");
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState("");
  const available = activity === "bess2" || activity === "bess4";

  function changeActivity(value: Activity) {
    setActivity(value);
    if (value === "bess2") {
      setNominalKwh("30");
      setInverterKw("10");
    } else if (value === "bess4") {
      setNominalKwh("96");
      setInverterKw("20");
      setNewPvKw("25");
    }
    setResult(null);
    setError("");
  }

  function calculate() {
    if (!available) return;
    try {
      setError("");
      const common = { nominalKwh: Number(nominalKwh), inverterKw: Number(inverterKw), network, rate: PRC_PLANNING_RATE, fees: 0 };
      setResult(activity === "bess2"
        ? calculateBess2PlanningEstimate(common)
        : calculateBess4PlanningEstimate({ ...common, implementationDate, newPv, newPvKw: newPv ? Number(newPvKw) : 0 }));
    } catch (caught) {
      setResult(null);
      setError(caught instanceof Error ? caught.message : "Unable to calculate");
    }
  }

  return <CalculatorShell active="prc-calculator" view="rep" title="NSW Battery PRC Calculator" eyebrow="SIMPLE REP ESTIMATE" description="Choose the NSW battery activity and enter only the project details needed for an indicative PRC estimate. Compliance confirmation remains a management control.">
    <section className={styles.panel}>
      <header className={styles.panelHead}><div><span className={styles.eyebrow}>BESS ACTIVITY</span><h2>Complete the fields to calculate your return</h2><p>BESS2 and BESS4 are available now. The remaining activities are marked Coming Soon.</p></div></header>
      <div className={layout.calculatorSplit}>
        <div className={layout.inputPane}>
          <div className={`${styles.grid} ${layout.inputGrid}`}>
            <label className={layout.fullWidth}><span>Activity</span><select value={activity} onChange={(event) => changeActivity(event.target.value as Activity)}>
              <option value="bess1">{activityLabels.bess1}</option><option value="bess2">{activityLabels.bess2}</option><option value="bess3">{activityLabels.bess3}</option><option value="bess4">{activityLabels.bess4}</option><option value="bess5">{activityLabels.bess5}</option>
            </select></label>
            {!available ? <div className={layout.comingSoon}><span>{activityLabels[activity]}</span><strong>Coming Soon</strong><p>This activity is listed for visibility but its approved Yello calculation has not been released.</p></div> : <>
              {activity === "bess4" && <label><span>Installation date</span><input type="date" value={implementationDate} onChange={(event) => setImplementationDate(event.target.value)} /><small>BESS4 applies from 7 September 2026 under the current NSW Rule.</small></label>}
              <label><span>Nominal battery capacity (kWh)</span><input type="number" min="0" step="0.1" value={nominalKwh} onChange={(event) => setNominalKwh(event.target.value)} /><small>Planning uses 90% of nominal; management verifies the approved usable capacity.</small></label>
              <label><span>Battery inverter output (kW)</span><input type="number" min="0" step="0.1" value={inverterKw} onChange={(event) => setInverterKw(event.target.value)} /></label>
              {activity === "bess4" && <><label><span>New solar installed within 90 days?</span><select value={newPv ? "Yes" : "No"} onChange={(event) => setNewPv(event.target.value === "Yes")}><option>Yes</option><option>No</option></select></label>{newPv && <label><span>New solar photovoltaic capacity (kW)</span><input type="number" min="0" step="0.1" value={newPvKw} onChange={(event) => setNewPvKw(event.target.value)} /><small>Must be at least 25% of estimated usable battery capacity.</small></label>}</>}
              <label className={layout.fullWidth}><span>Distribution network</span><select value={network} onChange={(event) => setNetwork(event.target.value)}><option value="">Select distribution network</option><option>Ausgrid</option><option>Endeavour Energy</option><option>Essential Energy</option></select></label>
            </>}
          </div>
          {available && <div className={styles.actions}><button onClick={calculate}>Calculate PRCs</button></div>}
          {error && <div className={`${styles.notice} ${styles.error}`}>{error}</div>}
          <div className={styles.notice}>Indicative estimate only. Management must verify the approved product, exact usable capacity, site, installer, evidence, network approval and all applicable NSW eligibility controls before the rebate is quoted or claimed.</div>
        </div>
        <aside className={layout.outputPane} aria-live="polite">
          {result ? <><div className={`${styles.result} ${layout.result}`}><div><span>Activity</span><strong>{activity.toUpperCase()}</strong></div><div><span>Estimated usable capacity</span><strong>{result.estimatedUsableKwh.toFixed(2)} kWh</strong></div><div><span>Calculation capacity</span><strong>{result.calculationCapacityKwh.toFixed(2)} kWh</strong></div><div><span>Network factor</span><strong>{result.networkLossFactor}</strong></div><div className={layout.totalCount}><span>Estimated PRCs</span><strong>{result.certificates}</strong></div><div className={layout.totalPrice}><span>Estimated return</span><strong>{money.format(result.proceeds)}</strong></div></div><div className={layout.reviewNotice}><strong>Management Review Required</strong><span>This planning result is not compliance approval or certificate confirmation.</span></div></> : <div className={layout.resultPlaceholder}><span>{available ? "PRC CALCULATION RESULTS" : activityLabels[activity]}</span><strong>{available ? "Ready when you are." : "Coming Soon"}</strong><p>{available ? "Enter the activity details on the left and calculate to see the planning estimate." : "BESS2 and BESS4 remain available in this release."}</p></div>}
        </aside>
      </div>
    </section>
  </CalculatorShell>;
}
