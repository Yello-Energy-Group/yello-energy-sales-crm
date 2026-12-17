"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { hostedReview } from "@/lib/hosting/profile";
import Link from "@/components/review-link";
import { CrmSidebarNav } from "@/components/crm-sidebar-nav";
import "../client-profile.css";

type MondaySource={status:"Provisional QA only";source:string|null;received:string|null};
type Profile={monday?:MondaySource;lead:string;client:string;form:Record<string,string>};
function details(form:Profile["form"]){
  const fields=[
    ["Site Type","siteType"],
    ...(form.siteType==="Commercial"?[["Company Name","companyName"],["Business Name","businessName"],["Industry","industry"]]:[]),
    ["Client Name","clientName"],
    ...(form.siteType==="Commercial"?[["Position","position"],["ABN","abn"]]:[]),
    ["Contact 1","contact1"],["Contact 2","contact2"],["Email 1","email1"],["Email 2","email2"],
    ["Location","location"],["Suburb","suburb"],["Postcode","postcode"]
  ];
  return fields.filter(([,k])=>form[k]?.trim()).map(([label,k])=>
    <label key={k} className="cp-field"><span>{label}</span><input readOnly value={form[k]} /></label>);
}

export default function SavedLeadProfile(){
  const [row,setRow]=useState<Profile|null>(null);
  const [failed,setFailed]=useState(false);
  useEffect(()=>{
    if(!hostedReview)return;
    let generation=0;
    async function refresh(){
      const id=++generation;
      setRow(null);
      setFailed(false);
      if(document.hidden)return;
      try{
        const lead=/^#(PL-[0-9]{6,16})$/.exec(window.location.hash)?.[1];
        if(!lead || new URLSearchParams(window.location.search).get("mode")!=="rep")throw Error();
        const result=await fetch("/api/rep-lead",{method:"POST",headers:{"Content-Type":"application/json"},
          body:JSON.stringify({lead}),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(15000)});
        if(!result.ok)throw Error();
        const saved=await result.json();
        if(saved?.lead!==lead || saved.client!=="CID-"+lead.slice(3) ||
           !saved.form || typeof saved.form.clientName!=="string" || !saved.form.clientName.trim() ||
           !(saved.monday?.status==="Provisional QA only"&&saved.form.siteType==="")&&!["Residential","Commercial"].includes(saved.form.siteType) ||
           !Object.values(saved.form).every(v=>typeof v==="string"))throw Error();
        if(id===generation&&window.location.hash==="#"+lead)setRow(saved);
      }catch{if(id===generation)setFailed(true);}
    }
    void refresh();
    document.addEventListener("visibilitychange",refresh);
    window.addEventListener("hashchange",refresh);
    return ()=>{++generation;document.removeEventListener("visibilitychange",refresh);window.removeEventListener("hashchange",refresh);};
  },[]);
  if(!hostedReview)return null;
  return <main className="cp-app">
    <aside className="cp-sidebar">
      <div className="cp-logo"><Image src="/yello-energy-group-logo.jpg" alt="Yello Energy Group" width={529} height={139} priority /></div>
      <CrmSidebarNav active="client-profile" view="rep" restricted />
      <div className="cp-sidebar-message"><span>YOUR CLIENT. YOUR NEXT MOVE.</span><strong>We&apos;ll Keep the Path Clear.</strong></div>
      <div className="cp-user"><strong>Sales workspace</strong></div>
    </aside>
    <section className="cp-workspace">
      <header className="cp-topbar"><div><span>CLIENT PROFILE</span><strong>Original lead details</strong></div></header>
      <div className="cp-content">
        {row&&<section className="cp-hero"><div><span>{row.client} · {row.lead}</span><h1>{row.form.clientName}</h1></div></section>}
        <nav className="cp-client-actions" aria-label="Client actions">
          <Link href="/rep-leads?mode=rep">← Back to Lead Management</Link>
          {row&&<Link href={"/lead-creation?mode=rep#"+row.lead}>View Lead →</Link>}
        </nav>
        {failed?<p role="alert">Client unavailable. Return to My Lead Management and check your assignment.</p>:
          !row?<p role="status">Checking access…</p>:
          <div className="cp-layout"><div className="cp-profile-body">
            <section className="cp-card">
              <div className="cp-section-intro"><div><span>Step 01</span><h2>Client Details</h2><p>Identity and contact information.</p></div><em>Read only</em></div>
              {row.monday&&<p role="status">{row.monday.status} · Lead Source · {row.monday.source??"Not recorded"} · Lead Received · {row.monday.received??"Not recorded"}</p>}
              <div className="cp-form-grid">{details(row.form)}</div>
            </section>
          </div></div>}
      </div>
    </section>
  </main>;
}
