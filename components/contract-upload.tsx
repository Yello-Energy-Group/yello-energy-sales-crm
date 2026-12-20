"use client";
import { useState } from "react";
import { supportFor, fileIssue } from "./support-files";
import { prompts } from "./manual-pdf";

const reviewGroups = {
  "Client": [
    "Site Type",
    "Preferred Name",
    "Legal Name",
    "Contact 1",
    "Contact 2 or confirmed absent",
    "Email 1",
    "Email 2 or confirmed absent",
    "Location",
    "Suburb",
    "Postcode",
    "Bill Amount",
    "Commercial details if applicable (company, trading name, industry, position and ABN)"
  ],
  "Site": [
    "System Type",
    "Connection Type",
    "Building Type",
    "Strata Managed",
    "Phase Type",
    "Roof Type",
    "Height",
    "Site Visit",
    "Remote Site Visit",
    "Visit notes or confirmed not required"
  ],
  "Grid": [
    "Grid Provider",
    "Retailer Name",
    "Meter Number",
    "Pole Number if applicable",
    "Lot/DP Number if applicable"
  ],
  "Product": [
    "System type and all signed product rows",
    "Panel quantity, size, model and brand if sold",
    "Battery quantity, size, model and brand if sold",
    "Each inverter size, type, quantity, brand, model and phase if sold",
    "Racking system, rail and kit quantities and brand if sold",
    "Cabinet size, quantity, model and brand if sold",
    "EV charger size, quantity, model and brand if sold"
  ],
  "Price": [
    "Total Price",
    "STC Value",
    "Discount Applied",
    "Deposit Checked",
    "OFP Price",
    "OFP Balance",
    "Total Extras",
    "Extras Included / Discount",
    "Extra Balance",
    "Final OFP Balance",
    "OFP Pay Mode",
    "Payment Notes"
  ],
  "Documents": [
    "Site Instructions / Rep Advice",
    "All applicable details agree across the contract and supporting files"
  ]
} as const;
// These are transcriptions for the assigned Admin review, never inferred from a tick.
const adminValues = [
  "Preferred Name","Legal Name","Contact 1","Email 1","Suburb","Postcode",
  "Building Type","Phase Type","Roof Type","Height","Site Instructions / Rep Advice"
];
const visitNotes = ["Site Visit Notes","Remote Visit Notes"];
// Keep the original Client Profile choices separate from the review checkboxes.
const visitStatuses = ["Visit Done","Visit Post Contract","Visit Pre Contract","Scheduled Visit","Request Inspection","Visit not Required"];
const remoteMethods = ["Pictures Given","Video Given","Video Call","Google View","Request Inspection"];
const priceAmounts = [
  "Discount Applied","OFP Balance","Total Extras","Extras Included / Discount","Extra Balance","Final OFP Balance"
] as const;
const dollarInput = {type:"number",min:0,max:999999999999.99,step:"0.01"} as const;
const fields = [
  ["clientName","Customer name"],["location","Installation address"],["saleDate","Sale date"],
  ["signingRep","Rep on contract"],["site","Site type"],["systemType","System type"],
  ["gridProvider","Grid provider"],["connectionType","Connection type"],["nmi","NMI"],
  ["priceCents","Total price ($)"],["ofpCents","OFP price ($)"],["stcCents","STC value ($)"]
];

function clearReview(form: HTMLFormElement, notifyNmiReset:()=>void) {
  for (const el of form.querySelectorAll<HTMLInputElement>('input[name^="verify-"],input[name="prices"],input[name="productsQuantities"],input[name="revisionAmendments"]')) el.checked=false;
  const source=form.querySelector<HTMLSelectElement>('select[name="nmiSource"]');
  if(source?.value){
    source.value="";
    notifyNmiReset();
  }
}

export function ContractUpload({sale,lead,client,revision,onSaved,staffEvidence=false}:{
  sale:string; lead:string; client:string; revision:number; onSaved:()=>void; staffEvidence?:boolean
}) {
  const support=supportFor(staffEvidence);
  const [strata,setStrata] = useState("");
  const [selected,setSelected] = useState<Record<string,number>>({});
  const [lines, setLines] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [nmiReset,setNmiReset] = useState(false);
  const resetChecks=(form:HTMLFormElement)=>clearReview(form,()=>setNmiReset(true));
  async function submit(form: HTMLFormElement) {
    if (busy) return;
    const data = new FormData(form);
    const value = (k:string) => String(data.get(k) ?? "").trim() || null;
    const list = (k:string) => value(k)?.split(/\r?\n/).map(s=>s.trim()).filter(Boolean) ?? [];
    const pdf = data.get("pdf");
    if (!(pdf instanceof File) || !pdf.size || pdf.size > 12582912 || pdf.type !== "application/pdf")
      return setError("Choose a PDF up to 12 MiB.");
    if (!pdf.name.toLowerCase().includes(value("clientName")?.split(/\s+/)[0].toLowerCase() || "") ||
        !/(contract|proposal|signed).*\.pdf$/i.test(pdf.name))
      return setError("Include the customer’s first name and signed, contract or proposal in the PDF filename.");
    const problem = fileIssue(data,value("clientName") ?? "",value("strata"),pdf,staffEvidence);
    if (problem) return setError(problem);
    // Convert exact decimal digits. Never round signed amounts or infer a zero from a blank.
    const cents:Record<string,number|null> = {};
    for (const [key,label] of [
      ...fields.filter(([k])=>k.endsWith("Cents")),["deposit","Deposit"],
      ...priceAmounts.map(k=>["price-"+k,k])
    ]) {
      const raw=value(key);
      if (raw===null) {cents[key]=null;continue;}
      if (!/^(?:[0-9]{1,12}(?:\.[0-9]{1,2})?|\.[0-9]{1,2})$/.test(raw))
        return setError(`Check ${label}. Enter $0 to $999,999,999,999.99 with at most two decimal places.`);
      const [dollars,fraction=""]=raw.split(".");
      cents[key]=Number(dollars+fraction.padEnd(2,"0"));
    }
    const snapshot=Object.fromEntries(fields.map(([k])=>[k,k.endsWith("Cents")?cents[k]:value(k)]));
    const products = Array.from({length:lines},(_,i)=>({
      group:value("group"+i), name:value("name"+i), quantity:Number(value("qty"+i)),
      ...(value("capacity"+i) ? {capacity:value("capacity"+i)} : {})
    }));
    const body = new FormData();
    body.set("sale",sale); body.set("lead",lead); body.set("client",client); body.set("revision",String(revision));
    body.set("pdf",pdf);
    for (const [label] of support) {
      const file = data.get(label);
      if (file instanceof File && file.size) {
        body.set(label,file);
        body.set("verified-"+label,"yes");
      }
    }
    body.set("fields",JSON.stringify({...snapshot,products,extras:list("extras"),openItems:list("openItems"),
      strata:value("strata"),paymentMethod:value("paymentMethod")}));
    const priceDetails={...Object.fromEntries(priceAmounts.map(k=>[k,cents["price-"+k]])),
      "Payment Notes":value("price-Payment Notes")};
    const adminDetails=Object.fromEntries([...adminValues,...visitNotes].map(k=>[k,value("admin-"+k)]));
    const verification={adminDetails,priceDetails,depositCents:cents.deposit,
      ...(staffEvidence?{inspection:{site:value("inspectionSite"),remote:data.getAll("inspectionRemote")}}:{}),
      nmiSource:value("nmiSource"),items:Object.fromEntries(Object.values(reviewGroups).flat().map(k=>[k,data.has("verify-"+k)]))};
    body.set("review",JSON.stringify({verification,date:value("date"),checks:Object.fromEntries(Object.keys(prompts).map(k=>[k,data.has(k)]))}));
    setBusy(true); setError("");
    try {
      if (pdf.size > 4194304) {
        const bytes = pdf.size;
        const hash = await crypto.subtle.digest("SHA-256",await pdf.arrayBuffer());
        const digest = Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,"0")).join("");
        for (let offset=0; offset<bytes; offset+=1048576) {
          const end = Math.min(bytes,offset+1048576);
          const part = new FormData();
          for (const k of ["sale","lead","client","revision"]) part.set(k,String(body.get(k)));
          part.set("upload",JSON.stringify({digest,bytes,offset}));
          part.set("pdf",pdf.slice(offset,end,"application/pdf"),pdf.name);
          const ack = await fetch("/api/upload-contract",{method:"POST",body:part,redirect:"error",cache:"no-store"});
          if (!ack.ok || (await ack.json())?.next !== end) throw Error();
        }
        body.set("upload",JSON.stringify({digest,bytes,offset:bytes}));
        body.set("pdf",pdf.slice(0,0,"application/pdf"),pdf.name);
      }
      const res = await fetch("/api/upload-contract",{method:"POST",body,redirect:"error",cache:"no-store"});
      if (!res.ok || (await res.json())?.saved !== true) throw Error();
      onSaved();
    } catch { setBusy(false); setError("Save unconfirmed. Refresh status before retrying. Check the assignment, signed date and original PDF."); }
  }
  return <details>
    <summary>Upload and verify signed contract · {sale} · Revision {revision}</summary>
    <p>Client {client} · Lead {lead}. Open the original contract and check it against this assignment. Enter only signed values. Leave unknown optional fields blank.</p>
    <form onChange={e=>{
      const target:EventTarget=e.target;
      if (!(target instanceof HTMLInputElement && target.type==="checkbox" && target.name!=="inspectionRemote") &&
          !(target instanceof HTMLSelectElement && target.name==="nmiSource")) {
        resetChecks(e.currentTarget);
      }
      if (!(target instanceof HTMLInputElement)) return;
      const newSource=["pdf","clientName","location","date"].includes(target.name);
      if (newSource||target.name.startsWith("admin-")) {
        for (const box of e.currentTarget.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'))
          if(newSource||box.name!=="inspectionRemote")box.checked=false;
        const site=e.currentTarget.querySelector<HTMLSelectElement>('select[name="inspectionSite"]');
        if(newSource&&site)site.value="";
      }
    }} onSubmit={e=>{e.preventDefault();void submit(e.currentTarget);}}>
      <fieldset disabled={busy} style={{display:"grid",gap:12}}>
        <legend>Signed contract</legend>
        <label>Original PDF up to 12 MiB, named with the customer’s first name and contract keyword
          <input required type="file" name="pdf" accept="application/pdf"/></label>
        {fields.map(([k,label])=><label key={k}>{label} <input name={k} maxLength={300}
          required={["clientName","location","priceCents"].includes(k)}
          {...(k.endsWith("Cents")?dollarInput:{type:k==="saleDate"?"date":"text"})}/></label>)}
        <label>OFP pay mode <select name="paymentMethod"><option value="">Not supplied</option>
          {["Bank","Cash","Bank + Cash","Finance"].map(x=><option key={x}>{x}</option>)}</select></label>
        <label>Strata managed <select name="strata" value={strata} onChange={e=>{setStrata(e.target.value);setSelected(prev=>({...prev,"Strata Approval":0}));}}><option value="">Unknown</option><option>Yes</option><option>No</option></select></label>
        <fieldset><legend>Supporting documents</legend>
          <p>Open each original and check the customer, site, document type and revision before confirming. Leave missing files blank for Management. Supporting files can total 4 MiB. For contracts up to 4 MiB the combined limit remains 4 MiB.</p>
          {staffEvidence===true && <p>Attach PV Design if the sale includes panels and Battery Location if it includes a battery. Check every product against the signed contract. List any conflicts under Other outstanding items for Management review.</p>}
          {support.map(([label,word])=>label==="Strata Approval" && strata!=="Yes" ? null :
            <div key={label}>
              <label>{label} · include “{word}”{label==="Identification"?" or a separate “ID”":""} and the customer’s first name
                <input type="file" name={label} accept=".pdf,.png,.jpg,.jpeg" onChange={e=>{
                  const chosen = !!e.target.files?.length;
                  setSelected(prev=>({...prev,[label]:chosen?(prev[label]||0)+1:0}));
                }}/></label>
              {!!selected[label] && <label key={selected[label]}>
                <input name={"verified-"+label} type="checkbox" value="yes" required/>
                I checked this {label} against the customer, site and signed revision.
              </label>}
            </div>)}
        </fieldset>
        {Array.from({length:lines},(_,i)=><fieldset key={i}><legend>Product {i+1}</legend>
          <label>Group <input required name={"group"+i}/></label>
          <label>Product <input required name={"name"+i}/></label>
          <label>Quantity <input required type="number" min="1" max="99999999" name={"qty"+i}/></label>
          <label>Capacity with unit <input name={"capacity"+i}/></label>
        </fieldset>)}
        <div><button type="button" onClick={e=>{resetChecks(e.currentTarget.form!);setLines(lines+1)}}>Add product</button>
          {lines>1 && <button type="button" onClick={e=>{resetChecks(e.currentTarget.form!);setLines(lines-1)}}>Remove last product</button>}</div>
        <label>Signed extras, one per line <textarea name="extras"/></label>
        <label>Other outstanding items, one per line <textarea name="openItems"/></label>
        <label>Customer acceptance date <input type="date" required name="date"/></label>
        <p>Copy amounts in dollars from the signed original. Enter zero only when explicitly stated. Leave unknown amounts blank. These entries do not record a payment.</p>
        <label>Deposit on signed contract ($) <input {...dollarInput} name="deposit"/></label>
        {priceAmounts.map(k=><label key={k}>{k} ($) <input {...dollarInput} name={"price-"+k}/></label>)}
        <label>Payment Notes <textarea name="price-Payment Notes" maxLength={1500}/></label>
        <label>I matched the NMI for this installation to
          <select name="nmiSource" onChange={e=>{if(e.currentTarget.value)setNmiReset(false)}}><option value="">Not verified</option>
            {["Signed Contract","PV Design","Meter Pic","Site Legend"].map(source=><option key={source}>{source}</option>)}
          </select>
        </label>
        <p>Review each item against the signed original and supporting documents. For conditional items, confirm from the evidence that they apply and match or that they do not apply. Leave uncertain items unchecked. Changes to the source details clear these checks.</p>
        <p>Copy the details below from this revision’s evidence before ticking the checks. Leave unknown values blank for Management. For inapplicable details, record the reason only when supported. Leave visit notes blank when no visit was required.</p>
        {Object.entries(reviewGroups).map(([group,items])=><fieldset key={group}>
          <legend>{group}</legend>
          {items.map(label=><div key={label}>
            {staffEvidence && label==="Site Visit" && <label style={{display:"block"}}>Site Visit from evidence{" "}
              <select name="inspectionSite" defaultValue="">
                <option value="">Not supplied</option>
                {visitStatuses.map(status=><option key={status}>{status}</option>)}
              </select>
            </label>}
            {staffEvidence && label==="Remote Site Visit" && <details>
              <summary>Remote Site Visit from evidence</summary>
              {remoteMethods.map(method=><label key={method} style={{display:"block"}}>
                <input type="checkbox" name="inspectionRemote" value={method}/> {method}
              </label>)}
              <small>Select only recorded options. A request or booking does not confirm an inspection.</small>
            </details>}
            {(label==="Visit notes or confirmed not required"?visitNotes:adminValues.includes(label)?[label]:[]).map(k=>
              <label key={k} style={{display:"block"}}>{k} from evidence{" "}
                {visitNotes.includes(k)||k==="Site Instructions / Rep Advice"
                  ?<textarea name={"admin-"+k} maxLength={1500}/>
                  :<input name={"admin-"+k} maxLength={300} type={k==="Email 1"?"email":"text"}/>}
              </label>)}
            <label style={{display:"block"}}><input type="checkbox" name={"verify-"+label}/> {label}</label>
          </div>)}
        </fieldset>)}
        {Object.entries(prompts).map(([k,label])=><label key={k}>
          <input type="checkbox" required={k==="signature"||k==="customerSite"} name={k}/> {label}</label>)}
        <p>Signature, date, customer and site must match. Unticked checks, missing supporting documents and unverified checklist items go to Management after your separate declaration. This saves a permanent signed version.</p>
        {nmiReset && <p role="status"><strong>Your edits cleared the NMI check.</strong> Check the number against the document again and reselect its source, or leave it unverified for Management review.</p>}
        <button type="submit" className="primary">{busy?"Saving…":"Save contract and verification"}</button>
        {error && <p role="alert">{error}</p>}
      </fieldset>
    </form>
  </details>;
}
