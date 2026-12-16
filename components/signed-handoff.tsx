"use client";
import { useEffect, useState } from "react";
import { ContractUpload } from "./contract-upload";
import { ManualPdf } from "./manual-pdf";

type Row = { id: string; sale: string; revision: number; client: string; kind: string;
  outstanding: string[]; status: "ready" | "pending" | "received" | "returned" };
const label = { ready: "Ready for rep declaration", pending: "Awaiting Management approval",
  received: "Received by Work Management", returned: "Returned to rep" };

export function SignedHandoff({ assignedSale, lead = null, client = null, management = false, readOnly = false }:
  { assignedSale?: string; lead?: string | null; client?: string | null; management?: boolean; readOnly?: boolean }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [state, setState] = useState<"loading" | "ready" | "saving" | "unknown">("loading");
  const [confirmed, setConfirmed] = useState("");
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setRows([]); setConfirmed(""); setState("loading");
    fetch("/api/signed-intake", { method: "POST", cache: "no-store", redirect: "error",
      headers: { "Content-Type": "application/json" }, signal: controller.signal,
      body: JSON.stringify({ mode: management ? "queue" : "review", id: null, lead, client }) })
      .then(async res => { if (!res.ok) throw Error(); return res.json(); })
      .then(data => {
        if (!Array.isArray(data)) throw Error();
        if (!controller.signal.aborted) { setRows(data); setState("ready"); }
      }).catch(() => { if (!controller.signal.aborted) setState("unknown"); });
    return () => controller.abort();
  }, [management, lead, client, refresh]);
  async function save(row: Row, mode: "declare" | "approve" | "return") {
    if (state !== "ready" || (mode === "declare" && confirmed !== row.id)) return;
    setState("saving");
    try {
      const res = await fetch("/api/signed-intake", { method: "POST", cache: "no-store", redirect: "error",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mode, id: row.id, lead, client }) });
      if (!res.ok) throw Error();
      const [saved] = await res.json();
      if (saved.id !== row.id || saved.sale !== row.sale || saved.revision !== row.revision ||
          saved.client !== row.client || saved.kind !== row.kind ||
          JSON.stringify(saved.outstanding) !== JSON.stringify(row.outstanding)) throw Error();
      setRows(old => old.map(r => r.id === row.id ? saved : r));
      setConfirmed(""); setState("ready");
    } catch { setRows([]); setState("unknown"); }
  }
  return <section className={management ? "ap-submission-approval" : "cp-final-submission"}>
    <header><h3>{management ? "Submission Approvals" : "Signed sale handover"}</h3></header>
    {state === "ready" && !readOnly && !management && lead && client &&
      <ManualPdf key={JSON.stringify([lead,client,refresh])} lead={lead} client={client}
        onSaved={() => { setConfirmed(""); setRefresh(n => n+1); }}/>}
    {state === "ready" && !readOnly && !management && lead && client && assignedSale &&
      !assignedSale.startsWith("HIST-TEST-") && (!rows.length || (rows.length === 1 &&
        rows[0].sale === assignedSale && rows[0].status === "returned")) &&
      <ContractUpload sale={assignedSale} lead={lead} client={client} revision={(rows[0]?.revision ?? 0)+1}
        onSaved={() => { setState("loading"); setConfirmed(""); setRefresh(n=>n+1); }}/>}
    <div role="status">{state === "loading" ? "Checking signed submissions…" : state === "saving" ? "Saving…" :
      state === "unknown" ? "Status unavailable. Refresh to check before retrying." :
      rows.length ? "" : management ? "No signed exceptions assigned to you." : "No verified signed submission is available for this lead and client."}</div>
    {rows.map(row => <article key={row.id}>
      <h4>{row.sale} · Revision {row.revision} · Client {row.client}</h4>
      <p>{row.kind} · {label[row.status]}</p>
      {!!row.outstanding.length && <><strong>Outstanding items remain open</strong>
        <ul>{row.outstanding.map((item, i) => <li key={i}>{item}</li>)}</ul></>}
      {!readOnly && !management && row.status === "ready" && <>
        <label className="cp-final-disclaimer"><input type="checkbox" checked={confirmed === row.id}
          disabled={state !== "ready"} onChange={e => setConfirmed(e.target.checked ? row.id : "")}/>
          I confirm that I have reviewed this signed revision, every completed item is accurate and all outstanding items remain my responsibility until supplied.</label>
        <button className="primary" type="button" disabled={state !== "ready" || confirmed !== row.id}
          onClick={() => void save(row,"declare")}>{row.outstanding.length ? "Send for Management Approval" : "Send Approved Submission"}</button>
      </>}
      {management && row.status === "pending" && <div className="ap-approval-actions">
        <button type="button" className="return" disabled={state !== "ready"} onClick={() => void save(row,"return")}>Return to Rep</button>
        <button type="button" className="approve" disabled={state !== "ready"} onClick={() => void save(row,"approve")}>Approve Sale With Outstanding Items</button>
      </div>}
    </article>)}
    <button type="button" disabled={state === "saving" || state === "loading"} onClick={() => setRefresh(n => n+1)}>Refresh status</button>
  </section>;
}
