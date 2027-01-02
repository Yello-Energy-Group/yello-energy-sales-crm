"use client";

import { useEffect,useState } from "react";
import { moneyCents,requestKey,type DiscountRequest } from "@/lib/pricing/sale-price";

const dollars = (n:number) => (n/100).toLocaleString("en-AU",{style:"currency",currency:"AUD"});

export function PriceApprovals() {
  const [rows,setRows]=useState<DiscountRequest[]>([]);
  const [selected,select]=useState<DiscountRequest>();
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  useEffect(()=>{
    const load=()=>setRows(JSON.parse(localStorage.getItem(requestKey) || "[]"));
    load();
    window.addEventListener("storage",load);
    return ()=>window.removeEventListener("storage",load);
  },[]);
  return <section className="ap-overview">
    <header><h2>Price Approvals</h2><b>{rows.length} requests</b></header>
    <div className="ap-overview-table-wrap"><table className="crm-front-register ap-overview-table">
      <thead><tr><th>Client</th><th>Deal ID</th><th>Package</th><th>Requested price</th><th>Action</th></tr></thead>
      <tbody>{rows.map(row=><tr key={row.at}><td>{row.client}</td><td>{row.input.dealId}</td><td>{row.label}</td>
        <td>{dollars(row.input.total)}</td><td><button disabled={busy} onClick={()=>{select(row);setMessage("");}}>Review</button></td></tr>)}
        {!rows.length && <tr><td colSpan={5}>No pending price requests.</td></tr>}</tbody>
    </table></div>
    {selected && <form key={selected.at} className="crm-period-search" onSubmit={async event=>{
      event.preventDefault();
      const form=event.currentTarget;
      const values=new FormData(form);
      const amount=moneyCents(String(values.get("amount")));
      if (!amount || !window.confirm("Approve "+dollars(amount)+" Manager Discount for "+selected.client+" at "+dollars(selected.input.total)+"?")) return;
      setBusy(true);
      try {
        const response=await fetch("/api/deal-quote",{method:"POST",headers:{"Content-Type":"application/json"},
          body:JSON.stringify({action:"manager-discount",input:selected.input,quote:selected.quote,amount,name:values.get("manager"),key:values.get("key")})});
        const data=await response.json();
        if(!response.ok || !data.allowed) {setMessage(data.error || "Approval failed.");return;}
        const remaining:DiscountRequest[]=JSON.parse(localStorage.getItem(requestKey) || "[]");
        const next=remaining.filter(row=>row.at!==selected.at);
        localStorage.setItem(requestKey,JSON.stringify(next));setRows(next);select(undefined);
        setMessage("Manager Discount approved. The rep can recheck the price.");
      } catch {setMessage("Could not verify approval. Check the request again.");}
      finally { form.reset();setBusy(false); }
    }}>
      <strong>{selected.client} / {dollars(selected.input.total)}</strong>
      <label>Manager Discount ($)<input required type="number" min="0.01" step="0.01" name="amount"/></label>
      <label>Manager name<input required name="manager"/></label>
      <label>Manager approval key<input type="password" required autoComplete="off" name="key"/></label>
      <button type="submit" disabled={busy}>Approve discount</button>
      <button type="button" disabled={busy} onClick={()=>select(undefined)}>Cancel</button>
    </form>}
    {message && <p role="status">{message}</p>}
  </section>;
}
