"use client";
import { useEffect, useState, type ReactNode } from "react";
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
        if(response.status!==204 || (scope!==page && scope!=="prototype"))throw Error();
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
  if (view!==page) return <p role="alert">Access unavailable. Sign in again.</p>;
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
  useEffect(()=>{
    let current=true;
    let timer:number;
    let original="";
    async function refresh(){
      try{
        const response=await fetch("/api/approval-detail",{cache:"no-store",redirect:"error",signal:AbortSignal.timeout(12000)});
        if(!response.ok)throw Error();
        const data=await response.json();
        if(!current)return;
        if(!data?.binding || !Array.isArray(data.outstanding) || (original && original!==data.binding))throw Error();
        original=data.binding;
        setRow(data);
        timer=window.setTimeout(refresh,30000);
      }catch{if(current){setRow(null);setFailed(true);}}
    }
    void refresh();
    return ()=>{current=false;window.clearTimeout(timer);};
  },[]);
  return <main className="ap-app">
    <aside className="ap-sidebar">
      <div className="ap-logo"><img src="/yello-energy-group-logo.jpg" alt="Yello Energy Group" width={529} height={139}/></div>
      <CrmSidebarNav active="approvals" view="management" restricted/>
    </aside>
    <section className="ap-workspace">
      <header><div><span>MANAGEMENT APPROVALS</span><strong>Review the assigned sale.</strong></div></header>
      <div className="ap-content">
        <nav className="ap-tabs" aria-label="Approval types"><button className="active">Submission Approvals</button></nav>
        {!row ? <p role="status">{failed?"Approval unavailable. Reopen your assignment.":"Checking assignment…"}</p> :
          <section className="ap-submission-approval" key={row.binding}>
            <h2>{row.sale} · Revision {row.revision}</h2><p>Client {row.client}</p>
            <aside className="ap-exception-note"><b>Outstanding items remain open</b>
              <ul>{row.outstanding.map((x,i)=><li key={i}>{x}</li>)}</ul></aside>
            {row.status==="pending" ? <form method="post" action="/approvals" className="ap-approval-actions">
              <input type="hidden" name="binding" value={row.binding}/>
              <button name="decision" className="return" value="return">Return to Rep</button>
              <button name="decision" className="approve" value="approve">Approve Sale With Outstanding Items</button>
            </form> : <p role="status">{row.status==="received"?"Received by Work Management":"Returned to rep"}</p>}
          </section>}
      </div>
    </section>
  </main>;
}
