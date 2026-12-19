"use client";
import { useEffect, useState } from "react";
import { SignedHandoff } from "@/components/signed-handoff";
import { hostedReview } from "@/lib/hosting/profile";

type Assignment = { lead: string; client: string; sale: string; until: number; staffEvidence?: boolean };
export function AssignedSales() {
  const [rows, setRows] = useState<Assignment[] | null>(null);
  const [selected, select] = useState("");
  useEffect(() => {
    let generation = 0;
    let timer: number;
    function clear() {
      ++generation;
      window.clearTimeout(timer);
      setRows([]);
      select("");
    }
    async function check() {
      const current = ++generation;
      window.clearTimeout(timer);
      try {
        if (!hostedReview) return clear();
        const res = await fetch("/api/assigned-submissions", {
          cache: "no-store", redirect: "error", signal: AbortSignal.timeout(12000)
        });
        const data = res.ok ? await res.json() : null;
        if (current !== generation) return;
        if (!Array.isArray(data) || !data.length) return clear();
        setRows(data);
        timer = window.setTimeout(check, 30000);
      } catch { if (current === generation) clear(); }
    }
    function resume(event: PageTransitionEvent) { if (event.persisted) void check(); }
    void check();
    window.addEventListener("pagehide", clear);
    window.addEventListener("pageshow", resume);
    return () => {
      ++generation;
      window.clearTimeout(timer);
      window.removeEventListener("pagehide", clear);
      window.removeEventListener("pageshow", resume);
    };
  }, []);
  const active = rows?.length === 1 ? rows[0] : rows?.find(row => row.sale === selected);
  return <section className="cp-card">
    <h1>My assigned submissions</h1>
    {!rows ? <p role="status">Checking assignments…</p> : !rows.length ?
      <p role="alert">No current assignment could be verified. Reload to check again.</p> :
      rows.length > 1 && <label>Sale <select value={active?.sale || ""} onChange={e => select(e.target.value)}>
        <option value="">Select a sale</option>
        {rows.map(row => <option key={row.sale} value={row.sale}>{row.sale}</option>)}
      </select></label>}
    {active && <SignedHandoff key={JSON.stringify([active.sale, active.lead, active.client, active.staffEvidence===true])}
      assignedSale={active.sale} lead={active.lead} client={active.client} staffEvidence={active.staffEvidence===true}/>}
  </section>;
}
