"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "@/components/review-link";
import { CrmSidebarNav } from "@/components/crm-sidebar-nav";
import { hostedReview } from "@/lib/hosting/profile";
import { useEffect, useRef, useState } from "react";
import base from "../lead-management/lead-management.module.css";
import styles from "./rep-leads.module.css";

const Prototype=dynamic(()=>import("./local-prototype"));
const DealActivity=dynamic(()=>import("./deal-activity"));
const dateTime=new Intl.DateTimeFormat("en-AU",{timeZone:"Australia/Sydney",dateStyle:"medium",timeStyle:"short"});
type MondaySource={status:"Provisional QA only";source:string|null;received:string|null};
type Lead = {monday?:MondaySource;canInspect?:true;lead:string;name:string;created:string};

export default function RepLeadViewPage(){
  const [scoped,setScoped]=useState<boolean|null>(hostedReview?null:false);
  useEffect(()=>{
    if(hostedReview)setScoped(new URLSearchParams(window.location.search).get("mode")==="rep");
  },[]);
  if(scoped===null)return null;
  return scoped?<RepList/>:<Prototype/>;
}

function RepList(){
  const [rows,setRows]=useState<Lead[]|null>(null);
  const [error,setError]=useState(false);
  const [query,setQuery]=useState("");
  useEffect(()=>{
    let generation=0;
    async function refresh(){
      const id=++generation;
      setRows(null);
      setError(false);
      try{
        const response=await fetch("/api/rep-lead",{method:"POST",headers:{"Content-Type":"application/json"},
          body:JSON.stringify({list:true}),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(20000)});
        if(!response.ok)throw Error();
        const {leads}=await response.json();
        if(!Array.isArray(leads)||!leads.every(r=>r&&Object.keys(r).length===(r.monday?.status==="Provisional QA only"||r.canInspect===true?4:3)&&typeof r.lead==="string"&&
           /^PL-[0-9]{6,16}$/.test(r.lead)&&typeof r.name==="string"&&r.name.trim()&&
           typeof r.created==="string"&&Number.isFinite(Date.parse(r.created))))throw Error();
        if(id===generation)setRows(leads);
      }catch{if(id===generation)setError(true);}
    }
    function visibility(){
      if(document.hidden){++generation;setRows(null);}
      else void refresh();
    }
    visibility();
    document.addEventListener("visibilitychange",visibility);
    return ()=>{++generation;document.removeEventListener("visibilitychange",visibility);};
  },[]);
  const search=query.trim().toLowerCase();
  const filtered=rows?.filter(r=>r.name.toLowerCase().includes(search)||r.lead.toLowerCase().includes(search));
  return (
    <main className={base.appShell}>
      <aside className={base.sidebar}>
        <div className={base.logoWrap}>
          <Image src="/yello-energy-group-logo.jpg" alt="Yello Energy Group" width={529} height={139} priority />
        </div>
        <CrmSidebarNav active="rep-leads" activeClass={base.active} view="rep" restricted />
        <section className={base.supportCard}>
          <span>Your Focus</span>
          <strong>Make the connection count.</strong>
          <p>Open the client, use the notes, and keep the next contact clear.</p>
        </section>
        <div className={base.userCard}><strong>Sales workspace</strong></div>
      </aside>
      <section className={base.workspace}>
        <div className={base.content}>
          <div className={base.breadcrumb}>Leads <b>›</b> My Leads</div>
          <section className={base.hero+" "+styles.repHero}>
            <div>
              <span className={base.kicker}>Your Allocated Leads</span>
              <h1>Start the Conversation.</h1>
              <p>Leads you create or receive appear here while they are assigned to you.</p>
            </div>
            {rows && <div className={styles.heroStats}><span>TOTAL LEADS</span><strong>{rows.length}</strong></div>}
          </section>
          <section className={base.registerCard+" "+styles.workCard}>
            <div className={base.registerHeading}>
              <div><span>My Lead View</span><h2>Clients Ready for Your Attention</h2></div>
              <Link href="/lead-creation?mode=rep">Lead Form</Link>
            </div>
            <div className={styles.toolbar}>
              <label className={base.searchField+" "+styles.searchField}>
                <span>Search My Leads</span>
                <div><b>⌕</b><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Name or PL number" /></div>
              </label>
              <button type="button" className={base.clearButton} onClick={()=>setQuery("")}>× Clear</button>
            </div>
            {error?<p role="alert">Leads unavailable. Check access and reload.</p>:!filtered?<p role="status">Loading leads…</p>:
            <div className={styles.leadRegister} role="table" aria-label="My lead register">
              <div className={styles.leadRegisterHead} role="row"><span>Client / Contact</span><span>Lead Status</span><span>Source</span><span>Created</span><span>Latest Update</span><span>View Lead</span></div>
              {filtered.map(row=>{
                const href="/lead-creation?mode=rep#"+row.lead;
                return <article key={row.lead} role="row">
                  <div className={styles.leadClientCell}><div className={styles.leadIdentity}>
                    <Link href={"/client-profile/lead?mode=rep#"+row.lead}><strong>{row.name}</strong></Link><small>{row.lead}</small>
                  </div></div>
                  {row.monday?<span>{row.monday.status}</span>:row.canInspect===true||/^PL-9000[0-9]{3}$/.test(row.lead)?<Qualification lead={row.lead}/>:<span>Unavailable</span>}<span>{row.monday?.source??"Unavailable"}</span>
                  {row.monday?<span>Received · {row.monday.received??"Not recorded"}</span>:<time dateTime={row.created} className={styles.leadDate}>{dateTime.format(new Date(row.created))}</time>}
                  <span>Unavailable</span>
                  <Link href={href} className={styles.viewLeadButton}>View Lead →</Link>
                </article>;
              })}
              {!filtered.length&&<div className={base.emptyState}><strong>{search?"No leads match this search.":"No assigned leads to show."}</strong></div>}
            </div>}
          </section>
        </div>
      </section>
    </main>
  );
}

type LeadState={status:"New Lead"|"Working On It"|"Qualified";canQualify:boolean;deal?:string;initialStage?:string;qualifiedAt?:string;activity?:boolean};

function Qualification({lead}:{lead:string}){
  const [showActivity,setShowActivity]=useState(false);
  const [saved,setSaved]=useState<LeadState|null>(null);
  const [contract,setContract]=useState<{sale:string;until:number}|null>(null);
  const [unconfirmed,setUnconfirmed]=useState(false);
  useEffect(()=>{
    if(!contract)return;
    const timer=window.setTimeout(()=>setContract(null),Math.max(0,contract.until-Date.now()));
    return ()=>window.clearTimeout(timer);
  },[contract]);
  const [failed,setFailed]=useState(false);
  const [pending,setPending]=useState(false);
  const busy=useRef(false);
  async function startContract(){
    if(busy.current||saved?.status!=="Qualified"||saved.canQualify||saved.deal!=="DEAL-"+lead.slice(3))return;
    busy.current=true;setPending(true);setContract(null);setUnconfirmed(false);
    try{
      const response=await fetch("/api/rep-lead",{method:"POST",body:JSON.stringify({lead,action:"begin-contract"}),
        headers:{"Content-Type":"application/json"},cache:"no-store",redirect:"error",signal:AbortSignal.timeout(35000)});
      if(!response.ok)throw Error();
      const result=await response.json();
      if(result?.lead!==lead || result.client!=="CID-"+lead.slice(3)||result.deal!==saved.deal||
         result.sale!=="YEG-"+lead.slice(3)||result.status!=="Awaiting signed contract"||
         !Number.isSafeInteger(result.until)||result.until<=Date.now())throw Error();
      setContract({sale:result.sale,until:result.until});
    }catch{setUnconfirmed(true);}
    finally{busy.current=false;setPending(false);}
  }
  async function inspect(qualify:boolean){
    if(busy.current || (qualify&&(!saved?.canQualify||saved.status==="Qualified")))return;
    busy.current=true;
    setPending(true);setFailed(false);setContract(null);setUnconfirmed(false);
    try{
      const body=qualify?{lead,action:"Qualified",previous:saved?.status,request:crypto.randomUUID()}:{lead,action:"inspect"};
      const response=await fetch("/api/rep-lead",{method:"POST",body:JSON.stringify(body),
        headers:{"Content-Type":"application/json"},cache:"no-store",redirect:"error",signal:AbortSignal.timeout(22000)});
      if(!response.ok)throw Error();
      const row=await response.json();
      if(row?.lead!==lead||row.client!=="CID-"+lead.slice(3)||
         !["New Lead","Working On It","Qualified"].includes(row.status)||
         row.canQualify!==(row.status!=="Qualified") || (qualify && row.status!=="Qualified")||
         (row.status==="Qualified" && (row.deal!=="DEAL-"+lead.slice(3)||row.initialStage!=="New Deal"||
           typeof row.qualifiedAt!=="string"||!Number.isFinite(Date.parse(row.qualifiedAt)))))throw Error();
      setSaved(row);
    }catch{setSaved(null);setFailed(true);}
    finally{busy.current=false;setPending(false);}
  }
  return <span>
    {failed&&<span role="alert">Status unconfirmed. </span>}
    {saved&&<strong>{saved.status}</strong>}
    {saved?.status==="Qualified"&&<small> · {saved.deal} · {saved.initialStage} · {dateTime.format(new Date(saved.qualifiedAt!))}</small>}
    {showActivity&&saved?.activity===true&&saved.status==="Qualified"&&saved.deal&&
      <DealActivity lead={lead} deal={saved.deal} onClose={()=>setShowActivity(false)}/>}
    <button type="button" disabled={pending} onClick={()=>saved?.activity===true&&saved.status==="Qualified"?setShowActivity(true):void inspect(saved?.canQualify===true)}>
      {pending?"Checking…":!saved?"Check status":saved.status==="Qualified"?"Reopen deal":"Mark Qualified"}
    </button>
    {saved?.status==="Qualified" && !saved.canQualify && !contract &&
      <button type="button" disabled={pending} onClick={()=>void startContract()}>Start contract</button>}
    {unconfirmed&&<small role="alert">Assignment unconfirmed. Check the deal and retry.</small>}
    {contract&&<small role="status">Awaiting signed contract · {contract.sale} · <Link href="/sales-submission">Open Sales Submission</Link>. If prompted, select {contract.sale}.</small>}
  </span>;
}
