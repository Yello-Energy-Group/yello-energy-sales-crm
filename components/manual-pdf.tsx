"use client";
import { useEffect, useState } from "react";

export const prompts = {
  signature: "I saw the customer’s signature and entered the acceptance date shown on this document.",
  customerSite: "Customer and installation details match.",
  productsQuantities: "Products, quantities and extras match.",
  prices: "Prices and payment details match.",
  revisionAmendments: "This is the correct revision, including applicable signed amendments.",
};
type Candidate = { id: string; sale: string; revision: number; session: string; snapshot: Record<string, unknown> };
type Scope = { lead: string; client: string; onSaved: () => void };
const fields = [
  ["clientName","Customer"],["location","Installation location"],["site","Site type"],
  ["systemType","System"],["products","Products and quantities"],["extras","Extras"],
  ["priceCents","Total price"],["ofpCents","Out-of-pocket amount"],["stcCents","STC value"],
  ["paymentMethod","Payment method"],["gridProvider","Grid provider"],["nmi","NMI"],
  ["connectionType","Connection"],["saleDate","Sale date"],["signingRep","Recorded rep"],
  ["kind","Submission type"],["outstanding","Outstanding items"]
];
function display(key: string, value: unknown) {
  if (value == null || value === "") return "Not supplied";
  if (key.endsWith("Cents")) return typeof value === "number" && Number.isSafeInteger(value)
    ? new Intl.NumberFormat("en-AU", { style:"currency", currency:"AUD" }).format(value/100) : "Unavailable";
  if (Array.isArray(value)) return value.length ? <ul>{value.map((item,i) =>
    <li key={i}>{key === "products" ? [item?.group,item?.name,item?.capacity].filter(Boolean).join(" · ") + " × " + item?.quantity : String(item)}</li>)}</ul> : "None listed";
  return String(value);
}
async function send({ lead, client }: Scope, review: unknown) {
  const response = await fetch("/api/manual-pdf", { method: "POST", cache: "no-store",
    redirect: "error", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ lead, client, review }) });
  if (!response.ok) throw Error();
  return response.json();
}
function DocumentCheck({ row, scope }: { row: Candidate; scope: Scope }) {
  const [file, setFile] = useState<File | null>(null);
  const [selection, setSelection] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  async function verify(form: HTMLFormElement) {
    if (!file || busy) return;
    setBusy(true); setError(false);
    try {
      const fields = new FormData(form);
      const checks = Object.fromEntries(Object.keys(prompts).map(k => [k, fields.get(k) === "on"]));
      const bytes = await file.arrayBuffer();
      if (new TextDecoder().decode(bytes.slice(0,5)) !== "%PDF-") throw Error();
      const digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
        x => x.toString(16).padStart(2, "0")).join("");
      const saved = await send(scope, { id: row.id, revision: row.revision, session: row.session,
        date: fields.get("date"), checks, digest });
      if (saved.saved !== row.id) throw Error();
      scope.onSaved();
    } catch { setBusy(false); setError(true); }
  }
  return <details>
    <summary>Verify signed PDF · {row.sale} · Revision {row.revision}</summary>
    <p>Open the original PDF in your document viewer. Compare it with this submission. Leave any mismatch unconfirmed.</p>
    <dl>{fields.map(([key, label]) => <div key={key}>
      <dt>{label}</dt><dd>{display(key,row.snapshot[key])}</dd>
    </div>)}</dl>
    <form onSubmit={e => { e.preventDefault(); void verify(e.currentTarget); }}>
      <fieldset disabled={busy}>
        <label>Select the same PDF for a local file check
          <input type="file" required accept="application/pdf" onChange={e => {
            setFile(e.target.files?.[0] ?? null); setError(false); setSelection(n => n+1);
          }}/>
        </label>
        <p>Only the file fingerprint is sent. The PDF stays on this device.</p>
        {file && <div key={selection}>
          <label>Customer acceptance date<input name="date" type="date" required/></label>
          <p>Confirm the signature, date, customer and site before saving. Leave any other unverified checks unticked.
            They will stay outstanding for Management along with the items above. Review and declare the submission after saving.</p>
          {Object.entries(prompts).map(([key, label]) => <label key={key}>
            <input type="checkbox" required={key === "signature" || key === "customerSite"} name={key}/>{label}</label>)}
          <button type="submit">Save PDF review</button>
        </div>}
      </fieldset>
      {error && <p role="alert">Verification unconfirmed. Check the original file and date, then refresh the submission before retrying.</p>}
    </form>
  </details>;
}
export function ManualPdf(scope: Scope) {
  const [rows, setRows] = useState<Candidate[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let current = true;
    send(scope, null).then(data => { if (current) setRows(data); })
      .catch(() => { if (current) setFailed(true); });
    return () => { current = false; };
  }, [scope.lead, scope.client]);
  if (failed) return <p role="alert">PDF review unavailable.</p>;
  return <>{rows?.map(row => <DocumentCheck key={row.id} row={row} scope={scope}/>)}</>;
}
