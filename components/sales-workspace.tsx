"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { hostedReview } from "@/lib/hosting/profile";
import { CrmSidebarNav } from "./crm-sidebar-nav";
import { AssignedSales } from "./assigned-sales";

declare global {
  interface Window {
    __salesAdmission?: { endpoint: string; pending: Promise<Response> };
  }
}

// Both views use the standard prototype routes. Only the server decides
// which contents the session can open. All actions recheck their own scope.
export function SalesWorkspace({page, children}:{page:"assignment"|"decision";children:ReactNode}) {
  const [view,setView]=useState("");
  useEffect(()=>{
    if (!hostedReview) return;
    let generation=0;
    let timer:number;
    function clear(){ ++generation; window.clearTimeout(timer); setView(""); }
    async function check(){
      const current=++generation;
      window.clearTimeout(timer);
      try {
        const endpoint=page==="assignment"?"/api/assigned-session":"/api/approval-session";
        const flight=window.__salesAdmission;
        const response=await (flight?.endpoint===endpoint ? flight.pending :
          fetch(endpoint,{cache:"no-store",redirect:"error",signal:AbortSignal.timeout(12000)}));
        if(current!==generation)return;
        const scope=response.headers.get("X-Sales-View");
        if(response.status!==204 || (scope!==page && scope!=="prototype" && !(scope==="owner" && page==="decision")))throw Error();
        setView(scope);
        timer=window.setTimeout(check,30000);
      }catch{if(current===generation)setView("denied");}
    }
    function resume(e:PageTransitionEvent){if(e.persisted)void check();}
    void check();
    window.addEventListener("pagehide",clear);
    window.addEventListener("pageshow",resume);
    return ()=>{clear();window.removeEventListener("pagehide",clear);window.removeEventListener("pageshow",resume);};
  },[page]);
  if (!hostedReview || view==="prototype") return <>{children}</>;
  if (!view) return <p role="status">Checking access…</p>;
  if (view==="owner" && page==="decision") return <ReviewerAssignments/>;
  if (view!==page) return <p role="alert">Access unavailable. <a href="/prototype-sign-in">Sign in again</a>.</p>;
  if (page==="decision") return <AssignedApproval/>;
  return <main className="cp-app">
    <aside className="cp-sidebar">
      <div className="cp-logo"><img src="/yello-energy-group-logo.jpg" alt="Yello Energy Group" width={529} height={139}/></div>
      <CrmSidebarNav active="sales-submission" view="rep" restricted/>
    </aside>
    <section className="cp-workspace">
      <header className="cp-topbar"><div><span>SALE SUBMISSION</span><strong>Review and submit the signed order.</strong></div></header>
      <div className="cp-content"><AssignedSales/></div>
    </section>
  </main>;
}

type Decision={sale:string;revision:number;client:string;outstanding:string[];status:"pending"|"received"|"returned";binding:string};
function AssignedApproval(){
  const [row,setRow]=useState<Decision|null>(null);
  const [failed,setFailed]=useState(false);
  const [outcome,setOutcome]=useState<"saving"|"received"|"returned"|"unknown"|null>(null);
  const submitted=useRef(false);
  async function decide(item:Decision,decision:"approve"|"return"){
    if(submitted.current || item.status!=="pending")return;
    submitted.current=true;
    setRow(null);
    setOutcome("saving");
    try{
      const response=await fetch("/approvals",{method:"POST",cache:"no-store",redirect:"error",
        signal:AbortSignal.timeout(20000),
        headers:{"Content-Type":"application/x-www-form-urlencoded","Accept":"application/json"},
        body:new URLSearchParams({binding:item.binding,decision}).toString()});
      if(!response.ok)throw Error();
      const ack=await response.json();
      const status=decision==="return"?"returned":"received";
      if(ack?.binding!==item.binding || ack.status!==status)throw Error();
      setOutcome(status);
    }catch{
      setOutcome("unknown");
    }
  }
  useEffect(()=>{
    let current=true;
    let timer:number;
    let original="";
    async function refresh(){
      try{
        const response=await fetch("/api/approval-detail",{cache:"no-store",redirect:"error",signal:AbortSignal.timeout(12000)});
        if(!response.ok)throw Error();
        const data=await response.json();
        if(!current || submitted.current)return;
        if(!data?.binding || !Array.isArray(data.outstanding) || (original && original!==data.binding))throw Error();
        original=data.binding;
        setRow(data);
        timer=window.setTimeout(refresh,30000);
      }catch{if(current && !submitted.current){setRow(null);setFailed(true);}}
    }
    if(!outcome)void refresh();
    return ()=>{current=false;window.clearTimeout(timer);};
  },[outcome]);
  return <main className="ap-app">
    <aside className="ap-sidebar">
      <div className="ap-logo"><img src="/yello-energy-group-logo.jpg" alt="Yello Energy Group" width={529} height={139}/></div>
      <CrmSidebarNav active="approvals" view="management" restricted/>
    </aside>
    <section className="ap-workspace">
      <header><div><span>MANAGEMENT APPROVALS</span><strong>Review the assigned sale.</strong></div></header>
      <div className="ap-content">
        <nav className="ap-tabs" aria-label="Approval types"><button className="active">Submission Approvals</button></nav>
        {outcome==="unknown" ? <p role="alert">Decision unconfirmed. <a href="/approvals">Check the assignment</a> before trying again.</p> :
        outcome==="saving" ? <p role="status">Saving decision…</p> :
        outcome ? <p role="status">{outcome==="returned"?"Returned to rep.":"Received by Work Management."} Outstanding items remain open.</p> :
        !row ? <p role="status">{failed?"Approval unavailable. Reopen your assignment.":"Checking assignment…"}</p> :
          <section className="ap-submission-approval" key={row.binding}>
            <h2>{row.sale} · Revision {row.revision}</h2><p>Client {row.client}</p>
            <aside className="ap-exception-note"><b>Outstanding items remain open</b>
              <ul>{row.outstanding.map((x,i)=><li key={i}>{x}</li>)}</ul></aside>
            {row.status==="pending" ? <div className="ap-approval-actions">
              <button type="button" className="return" onClick={()=>void decide(row,"return")}>Return to Rep</button>
              <button type="button" className="approve" onClick={()=>void decide(row,"approve")}>Approve Sale With Outstanding Items</button>
            </div> : <p role="status">{row.status==="received"?"Received by Work Management":"Returned to rep"}</p>}
          </section>}
      </div>
    </section>
  </main>;
}

type Reviewer={id:string;label:string};
type ReviewEntry={id:string;sale:string;revision:number;sequence:number;options:Reviewer[];assigned:Reviewer|null};
type OwnerQueue={binding:string;until:number;rows:ReviewEntry[]};
function ReviewerAssignments(){
  const [queue,setQueue]=useState<OwnerQueue|null>(null);
  const [notice,setNotice]=useState("Checking reviewer assignments…");
  const [reload,setReload]=useState(0);
  const [busy,setBusy]=useState(false);
  useEffect(()=>{
    let current=true;
    let timer:number;
    const hide=()=>{current=false;clearTimeout(timer);setQueue(null);};
    const refresh=async()=>{
      try{
        const response=await fetch("/api/reviewer-assignment",{headers:{"X-Sales-Owner":"1"},cache:"no-store",redirect:"error",signal:AbortSignal.timeout(12000)});
        if(!response.ok)throw Error();
        const data:OwnerQueue=await response.json();
        if(!current)return;
        if(!Array.isArray(data.rows)||!data.binding||!(data.until>Date.now()))throw Error();
        setQueue(data);
        timer=window.setTimeout(()=>{if(current){setQueue(null);setNotice("Assignment access expired.");}},Math.min(data.until-Date.now(),2147483647));
      }catch{if(current){setQueue(null);setNotice("Assignments unavailable. Refresh to check access.");}}
    };
    void refresh();
    window.addEventListener("pagehide",hide);
    return ()=>{current=false;window.clearTimeout(timer);window.removeEventListener("pagehide",hide);};
  },[reload]);
  async function save(entry:ReviewEntry,choice:string){
    if(!queue||busy||Date.now()>=queue.until||!choice)return;
    const mode=entry.assigned?"revoke":"assign";
    setBusy(true);setNotice("Saving…");
    try{
      const result=await fetch("/api/reviewer-assignment",{method:"POST",cache:"no-store",redirect:"error",signal:AbortSignal.timeout(12000),
        headers:{"Content-Type":"application/json","X-Sales-Owner":"1"},body:JSON.stringify({mode,choice,entry:entry.id,
          version:entry.revision,expected:entry.sequence,binding:queue.binding})});
      if(result.status!==204)throw Error();
      setNotice(mode==="assign"?"Reviewer assigned.":"Review access revoked.");
    }catch{setNotice("Save unconfirmed. Check the refreshed assignment before retrying.");}
    finally{setBusy(false);setQueue(null);setReload(n=>n+1);}
  }
  return <main className="ap-app">
    <aside className="ap-sidebar">
      <div className="ap-logo"><img src="/yello-energy-group-logo.jpg" alt="Yello Energy Group" width={529} height={139}/></div>
      <CrmSidebarNav active="approvals" view="management" restricted/>
    </aside>
    <section className="ap-workspace">
      <header><div><span>MANAGEMENT APPROVALS</span><strong>Assign submission reviewers</strong></div></header>
      <div className="ap-content">
        <nav className="ap-tabs" aria-label="Approval types"><button className="active">Submission Approvals</button></nav>
        <p>Access covers the listed revision only. Revoking access preserves any recorded decision.</p>
        <p role="status">{queue&&notice.startsWith("Checking")?"":notice}</p>
        <button disabled={busy} onClick={()=>{setQueue(null);setNotice("Checking reviewer assignments…");setReload(n=>n+1);}}>Refresh assignments</button>
        {queue?.rows.length===0&&<p>No submissions need assignment or have active owner-managed access.</p>}
        {queue?.rows.map(row=><section key={row.id+":"+row.sequence} className="ap-submission-approval">
          <h2>{row.sale} · Revision {row.revision}</h2>
          {row.assigned?<><p>Assigned to {row.assigned.label}</p>
            <button disabled={busy} onClick={()=>void save(row,row.assigned!.id)}>Revoke access</button></>:
            !row.options.length?<p>No active, eligible reviewer available.</p>:
            <form className="ap-approval-actions" onSubmit={event=>{event.preventDefault();void save(row,String(new FormData(event.currentTarget).get("reviewer")||""));}}>
              <label>Reviewer <select name="reviewer" required defaultValue="" disabled={busy}><option value="">Choose reviewer</option>
                {row.options.map(d=><option key={d.id} value={d.id}>{d.label}</option>)}</select></label>
              <button className="approve" disabled={busy}>Assign reviewer</button>
            </form>}
        </section>)}
      </div>
    </section>
  </main>;
}
