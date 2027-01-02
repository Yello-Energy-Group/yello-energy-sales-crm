"use client";

import { useEffect, useState } from "react";
import Link from "@/components/review-link";
import type { ClientRegisterRow } from "@/lib/client-register";

type Draft = { siteInstructions?: string; checks: Record<string,string>; confirmed: string[]; at: string };
export const draftKey = (rep: string, deal: string) => "yeg-sale-draft-v1:"+encodeURIComponent(rep)+":"+encodeURIComponent(deal);
export function readDraft(rep: string, deal: string): Draft | undefined {
  try {
    const data = JSON.parse(localStorage.getItem(draftKey(rep,deal)) || "null");
    if (data && typeof data.checks === "object" && data.checks && Array.isArray(data.confirmed) && typeof data.at === "string") return data;
  } catch { /* An unavailable draft can be started again from the won deal. */ }
}

export function DraftRegister({rep, rows, incomplete}: {incomplete:boolean; rep:string; rows:ClientRegisterRow[]}) {
  const [selected,setSelected] = useState("");
  const [,refresh] = useState(0);
  useEffect(() => {
    const update = () => refresh(n=>n+1);
    window.addEventListener("storage",update);
    window.addEventListener("pageshow",update);
    return () => {window.removeEventListener("storage",update);window.removeEventListener("pageshow",update);};
  },[]);
  const deals = rows.filter(row=>row.href && row.wonDealId).map(row=>({row,draft:readDraft(rep,row.wonDealId!)}));
  const drafts = deals.filter(entry=>entry.draft).sort((a,b)=>b.draft!.at.localeCompare(a.draft!.at));
  const choice = deals.find(({row,draft})=>!draft && row.wonDealId===selected)?.row;
  return <section className="draft-register">
    {!incomplete && <header><h2>Submit New Order</h2>
      <label>Won deal<select value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Select a won deal</option>
        {deals.filter(entry=>!entry.draft).map(({row})=><option key={row.wonDealId} value={row.wonDealId}>{row.preferredName} · {row.wonDealId}</option>)}</select></label>
      {choice?.href ? <Link href={choice.href}>Start order</Link> : <button disabled>Start order</button>}</header>}
    {incomplete && <><h2>Incomplete Orders</h2>{drafts.length ? <table><thead><tr><th>Client</th><th>Deal ID</th><th>Last saved</th><th></th></tr></thead><tbody>
      {drafts.map(({row,draft})=><tr key={row.wonDealId}><td>{row.preferredName}</td><td>{row.wonDealId}</td><td>{new Date(draft!.at).toLocaleString("en-AU",{timeZone:"Australia/Sydney"})}</td><td><Link href={row.href!}>Resume order</Link></td></tr>)}</tbody></table> : <p>No incomplete orders.</p>}</>}
  </section>;
}
