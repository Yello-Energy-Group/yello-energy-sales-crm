"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import styles from "../deals/deals.module.css";
import view from "./deal-activity.module.css";

const types=["External proposal","Call / Conversation","Email, SMS or WhatsApp","Client Request","Objection / Reason","Follow-Up","Timeframe","Private Rep Note"];
const time=new Intl.DateTimeFormat("en-AU",{timeZone:"Australia/Sydney",dateStyle:"medium",timeStyle:"short"});
type Entry={type:string;text:string;next:string;reason:string;date:string;reference?:string};
type Save={before:number;request:string;entry:Entry};
type History={revision:number;locked:boolean;history:{revision:number;at:string;entry:Entry}[]};

async function readActivity(lead:string,deal:string,signal:AbortSignal,save?:Save):Promise<History>{
  const response=await fetch("/api/rep-lead",{method:"POST",cache:"no-store",redirect:"error",signal,
    headers:{"Content-Type":"application/json"},
    body:JSON.stringify({lead,deal,action:save?"add-deal-note":"read-deal",...save})});
  if(!response.ok)throw Error();
  const row=await response.json();
  if(row?.lead!==lead||row.deal!==deal||row.client!=="CID-"+lead.slice(3)||
    !Array.isArray(row.history)||row.history.length!==row.revision||typeof row.locked!=="boolean")throw Error();
  return row;
}

export default function DealActivity({lead,deal,onClose}:{lead:string;deal:string;onClose:()=>void}){
  const dialog=useRef<HTMLDialogElement>(null);
  const active=useRef<AbortController|null>(null);
  const [saved,setSaved]=useState<History|null>(null);
  const [draft,setDraft]=useState<Entry>({type:"",text:"",next:"",reason:"",date:""});
  const [retry,setRetry]=useState<Save|null>(null);
  const [busy,setBusy]=useState(true);
  const timeframe=draft.type==="Timeframe",personal=draft.type==="Private Rep Note";
  const proposal=draft.type==="External proposal";
  const reference=draft.reference?.trim()??"";
  const ready=draft.type&&(proposal?reference&&!/[\x00-\x1f\x7f?&=]|:\/\//.test(reference):draft.text.trim())&&
    (personal||draft.next.trim())&&(!timeframe||(draft.reason.trim()&&draft.date));
  useEffect(()=>{
    const panel=dialog.current!;
    panel.showModal();
    const init=new AbortController();
    active.current=init;
    readActivity(lead,deal,AbortSignal.any([init.signal,AbortSignal.timeout(25000)]))
      .then(value=>{if(!init.signal.aborted)setSaved(value)})
      .catch(()=>{if(!init.signal.aborted)setSaved(null)})
      .finally(()=>{if(!init.signal.aborted){setBusy(false);active.current=null}});
    return ()=>{init.abort();active.current?.abort();panel.close()};
  },[lead,deal]);

  async function add(){
    if(active.current||!saved||saved.locked||!ready)return;
    const save=retry??{request:crypto.randomUUID(),before:saved.revision,entry:{
      ...draft,text:draft.text.trim(),next:draft.next.trim(),reason:draft.reason.trim(),...(proposal?{reference}:{})}};
    const op=new AbortController();active.current=op;setBusy(true);
    try{
      const confirmed=await readActivity(lead,deal,AbortSignal.any([op.signal,AbortSignal.timeout(30000)]),save);
      if(op.signal.aborted)return;
      setSaved(confirmed);setRetry(null);setDraft({type:"",text:"",next:"",date:"",reason:""});
    }catch{
      if(!op.signal.aborted)setRetry(save);
    }finally{if(!op.signal.aborted){active.current=null;setBusy(false)}}
  }
  return createPortal(<dialog ref={dialog} className={view.panel} aria-label={"Deal activity "+deal}
    onCancel={e=>{e.preventDefault();if(!busy)onClose()}}>
    <header><strong>{deal} · Deal activity</strong><button type="button" disabled={busy} onClick={onClose}>Close</button></header>
    {!saved?<p role="status">{busy?"Opening deal…":"Deal unavailable. Check your access and reopen."}</p>:<>
      {saved.locked?<p>Contract started. Deal history is read only.</p>:
      <section className={styles.noteComposer}>
        <header><span>Add Deal Note</span><h3>Record what happened and what happens next.</h3></header>
        <fieldset className={styles.noteFields} disabled={busy||!!retry}>
          <label><span>Note Type</span><select value={draft.type} onChange={e=>setDraft({type:e.target.value,text:"",next:"",reason:"",date:""})}>
            <option value="">Select note type</option>{types.map(t=><option key={t}>{t}</option>)}
          </select></label>
          {proposal&&<label><span>Proposal reference</span>
            <input maxLength={160} value={draft.reference??""} onChange={e=>setDraft({...draft,reference:e.target.value})}/>
            <small>Enter the external proposal ID only. Leave out links and pricing.</small>
          </label>}
          <label className={styles.noteText}><span>{personal?"Self Note":proposal?"Deal Note (optional)":"Deal Note"}</span>
            <textarea maxLength={2000} value={draft.text} onChange={e=>setDraft({...draft,text:e.target.value})}/></label>
          {timeframe&&<>
            <label><span>Timeframe Reason</span><input maxLength={500} value={draft.reason} onChange={e=>setDraft({...draft,reason:e.target.value})}/></label>
            <label><span>Expected Decision Date</span><input type="date" value={draft.date} onChange={e=>setDraft({...draft,date:e.target.value})}/></label>
          </>}
          <label><span>Next Action{personal?" (optional)":""}</span><input maxLength={500} value={draft.next} onChange={e=>setDraft({...draft,next:e.target.value})}/></label>
        </fieldset>
        {retry&&<p role="alert">Save unconfirmed. Retry the same note or reopen to check the latest history before editing.</p>}
        <button className={styles.addDealNote} type="button" disabled={!ready||busy} onClick={()=>void add()}>
          {busy?"Saving…":retry?"Retry same note":"Add to Deal Activity"}</button>
      </section>}
      <section className={styles.dealActivity} aria-live="polite">
        <header><h3>Deal Activity Log</h3><b>{saved.revision} entries</b></header>
        {saved.history.map(({revision,at,entry})=><div className={view.entry} key={revision}>
          <b>{entry.type}</b> · <time dateTime={at}>{time.format(new Date(at))} Sydney</time>
          {entry.reference&&<p>Proposal reference · {entry.reference}</p>}
          {entry.text&&<p>{entry.text}</p>}
          {entry.date&&<p>{entry.reason} · Expected decision {entry.date}</p>}
          {entry.next&&<p>Next action · {entry.next}</p>}
        </div>)}
      </section>
    </>}
  </dialog>,document.body);
}
