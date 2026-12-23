"use client";

import { hostedReview } from "@/lib/hosting/profile";
import { useRef } from "react";
import Image from "next/image";
import Link from "@/components/review-link";
import { CrmSidebarNav } from "@/components/crm-sidebar-nav";
import { FormEvent, useEffect, useMemo, useState } from "react";
import type { LeadSummary } from "@/lib/leads/lead-management";
import { formatLeadReference } from "@/lib/leads/lead-reference";
import { appendCreatedRepLead, appendLeadWorkEntry } from "@/lib/leads/rep-workspace-storage";
import styles from "./lead-creation.module.css";

const leadTypes = ["New Site", "Existing PV", "ADD PV", "New Construction", "Not Given"];
const siteTypes = ["Residential", "Commercial"];
const systemTypes = [
  "PV System",
  "PV + Battery System",
  "PV + Battery + EV",
  "PV + Cabinet Storage",
  "Battery System",
  "Battery + EV System",
  "Cabinet Storage",
  "Cabinet + PV System",
  "Cabinet + PV + EV",
  "EV Charger",
];
const appointmentTypes = ["Phone Consulation", "Site Consulatation", "Both Phone + Visit", "Not Given"];
const leadSources = [
  "Internet - Solar Choice",
  "Internet - Energy Smart",
  "Yello - Internal",
  "Yello - Referral",
  "Yello - Self Generated",
  "Advert - Newspaper",
  "Advert - SEO",
  "Advert - Meta Ad",
  "Call Centre - 1",
  "Call Centre - 2",
];
const repLeadSources = ["Yello - Referral", "Yello - Self Generated"];

type MondaySource={status:"Provisional QA only";source:string|null;received:string|null};
type FormState = {
  leadType: string;
  siteType: string;
  systemType: string;
  appointmentType: string;
  appointmentTimeDate: string;
  leadNotes: string;
  clientName: string;
  companyName: string;
  businessName: string;
  industry: string;
  position: string;
  abn: string;
  location: string;
  suburb: string;
  postcode: string;
  contact1: string;
  contact2: string;
  email1: string;
  email2: string;
  leadSource: string;
};

const initialForm: FormState = {
  leadType: "",
  siteType: "",
  systemType: "",
  appointmentType: "",
  appointmentTimeDate: "",
  leadNotes: "",
  clientName: "",
  companyName: "",
  businessName: "",
  industry: "",
  position: "",
  abn: "",
  location: "",
  suburb: "",
  postcode: "",
  contact1: "",
  contact2: "",
  email1: "",
  email2: "",
  leadSource: "",
};

function SelectField({
  label,
  value,
  options,
  onChange,
  required = true,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
  required?: boolean;
}) {
  return (
    <label className={styles.field}>
      <span>{label}{required && <b aria-label="required">*</b>}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)} required={required}>
        <option value="">Select {label.toLowerCase()}</option>
        {options.map((option) => <option key={option} value={option}>{option}</option>)}
      </select>
    </label>
  );
}

export default function LeadCreationPage() {
  const [form, setForm] = useState<FormState>(initialForm);
  const attempt = useRef("");
  const busy = useRef(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [lookup, setLookup] = useState("");
  const [lookupError, setLookupError] = useState("");
  const reopen = async (requested = lookup) => {
    if(!hostedReview || !repMode || busy.current || notice)return;
    const lead=requested.trim().toUpperCase();
    if(!/^PL-[0-9]{6,16}$/.test(lead)){ setLookupError("Enter a complete PL number.");return; }
    if(!createdLeadId && Object.keys(initialForm).some(k=>k!=="leadSource" && form[k as keyof FormState])){
      setLookupError("Save or clear your current form first.");return;
    }
    busy.current=true;setSaving(true);setLookupError("");
    if(createdLeadId){attempt.current="";setForm(initialForm);setCreatedLeadId("");setHandover("");setMonday(null);setSubmitted(false);}
    try{
      const response=await fetch("/api/rep-lead",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({lead}),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(15000)});
      if(!response.ok)throw Error();
      const row=await response.json();
      if(row?.lead!==lead || row.client!=="CID-"+lead.slice(3) || !row.form ||
        Object.keys(initialForm).some(k=>typeof row.form[k]!=="string"))throw Error();
      setHandover(row.handover??"");setMonday(row.monday??null);setForm(row.form);setCreatedLeadId(lead);setSubmitted(false);setAttempted(false);
    }catch{setLookupError("Lead unavailable. Check the number and your current assignment.");}
    finally{busy.current=false;setSaving(false);}
  };
  const [submitted, setSubmitted] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [fileError, setFileError] = useState("");
  const [allocating,setAllocating]=useState(false);
  const [roster,setRoster]=useState<{selection:string;name:string}[]|null>(null);
  const [rosterError,setRosterError]=useState(false);
  const [recipient,setRecipient]=useState("");
  const [handover,setHandover]=useState("");
  const [repMode, setRepMode] = useState(false);
  const [monday,setMonday]=useState<MondaySource|null>(null);
  const [createdLeadId, setCreatedLeadId] = useState("");
  const previewLeadReference = formatLeadReference("PL", 1000);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if(hostedReview && window.location.search==="?mode=allocate"){
      setAllocating(true);
      const abort=new AbortController();
      fetch("/api/lead-allocation",{cache:"no-store",redirect:"error",signal:abort.signal})
        .then(async r=>{
          if(!r.ok)throw Error();
          const list=await r.json();
          if(!Array.isArray(list)||list.some(x=>!x||typeof x.name!=="string"||typeof x.selection!=="string"))throw Error();
          if(!abort.signal.aborted)setRoster(list);
        }).catch(()=>{if(!abort.signal.aborted)setRosterError(true)});
      return ()=>abort.abort();
    }
    if (params.get("mode") === "rep") {
      setRepMode(true);
      setForm((current) => ({ ...current, leadSource: "Yello - Self Generated" }));
    }
  }, []);

  const requestedOnce=useRef(false);
  useEffect(() => {
    if(!hostedReview || !repMode || requestedOnce.current)return;
    requestedOnce.current=true;
    const match=/^#(PL-[0-9]{6,16})$/.exec(window.location.hash);
    if(!match)return;
    window.history.replaceState(null,"","/lead-creation?mode=rep");
    setLookup(match[1]);
    void reopen(match[1]);
  }, [repMode]);

  const update = (field: keyof FormState, value: string) => {
    setSubmitted(false);
    setForm((current) => ({ ...current, [field]: value }));
  };

  const requiredReady = useMemo(() => [
    form.leadType,
    form.siteType,
    form.systemType,
    form.appointmentType,
    form.leadNotes.trim(),
    form.clientName.trim(),
    form.contact1.trim(),
    form.leadSource,
  ].every(Boolean), [form]);

  const email1Valid = !form.email1 || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email1);
  const email2Valid = !form.email2 || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email2);
  const contact1Valid = !form.contact1 || form.contact1.replace(/\D/g, "").length >= 8;
  const contact2Valid = !form.contact2 || form.contact2.replace(/\D/g, "").length >= 8;
  const formReady = requiredReady && email1Valid && email2Valid && contact1Valid && contact2Valid;

  const updateClientName = (value: string) => {
    if (value !== form.clientName && files.length) {
      setFiles([]);
      setFileError("Client Name changed, so the selected files were cleared. Add files using the updated first name.");
    }
    update("clientName", value);
  };

  const acceptFiles = (selected: FileList | null) => {
    if (!selected?.length) return;
    const firstName = form.clientName.trim().split(/\s+/)[0]?.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (!firstName) {
      setFileError("Enter Client Name first, then upload files using the client’s first name.");
      return;
    }

    const incoming = Array.from(selected);
    const accepted = incoming.filter((file) => {
      const normalized = file.name.toLowerCase().replace(/[^a-z0-9]/g, "");
      return normalized.includes(firstName) && (normalized.includes("bill") || normalized.includes("meter"));
    });
    const rejected = incoming.filter((file) => !accepted.includes(file));

    setFiles((current) => {
      const combined = [...current, ...accepted];
      return combined.filter((file, index) => combined.findIndex((item) => item.name === file.name && item.size === file.size) === index);
    });
    setFileError(rejected.length
      ? `Not accepted: ${rejected.map((file) => file.name).join(", ")}. Use ${form.clientName.trim().split(/\s+/)[0]} + bill or meter in the filename.`
      : "");
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAttempted(true);
    if (!formReady) return;
    if (createdLeadId) return;
    if (hostedReview) {
      if ((!repMode && !allocating) || busy.current || files.length || form.appointmentTimeDate) return;
      if(allocating&&(!roster?.some(r=>r.selection===recipient)||!handover.trim()))return;
      attempt.current ||= crypto.randomUUID();
      busy.current = true;
      setSaving(true);
      setNotice("");
      try {
        const response = await fetch(allocating?"/api/lead-allocation":"/api/rep-lead", {
          method: "POST", headers: {"Content-Type":"application/json"},
          body: JSON.stringify({request:attempt.current,form,...(allocating?{selection:recipient,note:handover.trim()}:{})}),
          cache:"no-store", redirect:"error", signal:AbortSignal.timeout(15000)
        });
        if (!response.ok) throw Error();
        const saved = await response.json();
        if (typeof saved?.lead !== "string" || !/^PL-[0-9]{6,16}$/.test(saved.lead) ||
            saved.client !== "CID-" + saved.lead.slice(3) || (allocating && saved.selection!==recipient)) throw Error();
        setCreatedLeadId(saved.lead);
        setSubmitted(true);
      } catch {
        setNotice("Save unconfirmed. Retry this same form to check the original request. Do not start another lead.");
      } finally {
        busy.current = false;
        setSaving(false);
      }
      return;
    }
    const createdAt = new Date();
    const id = `LOCAL-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    const lead: LeadSummary = {
      id,
      leadCost: 0,
      leadOwner: repMode ? "Jack" : "Unassigned",
      leadStatus: "New Lead",
      leadType: form.leadType,
      leadSource: form.leadSource,
      clientName: form.clientName.trim(),
      location: [form.location.trim(), form.suburb.trim(), form.postcode.trim()].filter(Boolean).join(", "),
      companyName: form.companyName.trim() || undefined,
      siteType: form.siteType as LeadSummary["siteType"],
      leadCreationDate: createdAt.toISOString(),
      bookDateTime: form.appointmentTimeDate ? new Date(form.appointmentTimeDate).toISOString() : undefined,
      leadNotes: form.leadNotes.trim(),
      month: new Intl.DateTimeFormat("en-AU", { month: "long", timeZone: "Australia/Sydney" }).format(createdAt),
      year: Number(new Intl.DateTimeFormat("en-AU", { year: "numeric", timeZone: "Australia/Sydney" }).format(createdAt)),
      lastActivity: "Lead created",
      lastUpdatedAt: createdAt.toISOString(),
      nextAction: "Contact the client",
      contact: form.contact1.trim(),
      email: form.email1.trim() || undefined,
      documentsGiven: files.length,
    };
    appendCreatedRepLead(lead);
    appendLeadWorkEntry({ id: crypto.randomUUID(), leadId: id, createdAt: createdAt.toISOString(), kind: "Created", detail: `Lead created by ${repMode ? "Jack" : "Management"} · ${form.leadSource}` });
    setCreatedLeadId(id);
    setSubmitted(true);
  };

  return (
    <main className={styles.appShell}>
      <aside className={styles.sidebar}>
        <div className={styles.logoWrap}>
          <Image src="/yello-energy-group-logo.jpg" alt="Yello Energy Group" width={529} height={139} priority />
        </div>
        <CrmSidebarNav active="lead-creation" activeClass={styles.active} view={repMode ? "rep" : "management"} restricted={hostedReview && (repMode || allocating)} />
        <section className={styles.supportCard}>
          <span>Need a hand?</span>
          <strong>We&apos;re here to help.</strong>
          <p>Keep the conversation moving. Your team can help when you need them.</p>
          <button type="button">Open Sales Support</button>
        </section>
        <div className={styles.userCard}>
          {hostedReview ? <strong>Sales workspace</strong> : <><b>JR</b><div><strong>Jack Rep</strong><span>Sales Representative</span></div></>}
        </div>
      </aside>

      <section className={styles.workspace}>
        <header className={styles.topbar}>
          <div><span>Leads</span><strong>Own the Day.</strong></div>
          <label className={styles.globalSearch}><span>⌕</span>{hostedReview && repMode ?
            <input aria-label="Reopen lead by ID" placeholder="Enter PL number and press Enter" value={lookup}
              disabled={saving || !!notice} onChange={event=>setLookup(event.target.value)}
              onKeyDown={event=>{if(event.key==="Enter")void reopen();}}/> :
            <input placeholder="Search your clients or deals" />}</label>
          <Link href={repMode ? "/rep-notifications" : "/rep-notifications?view=management"} className={styles.notification} aria-label="Notifications">●</Link>
        </header>

        <div className={styles.content}>
          <div className={styles.breadcrumb}>Leads <b>›</b> Create Lead</div>
          <section className={styles.hero}>
            <div>
              <span className={styles.kicker}>Create a New Lead</span>
              <h1>Start Strong. Keep the Next Move Clear.</h1>
              <p>Capture the essentials now, then your client and activity history can follow the deal from the first conversation.</p>
            </div>
            <div className={styles.stageBadge}><span>Step 1</span><strong>Lead Creation</strong><small>Required fields are marked *</small></div>
          </section>

          <div className={styles.layoutGrid}>
            <form className={styles.formCard} onSubmit={submit} noValidate>
              {hostedReview && repMode && <Link href="/rep-leads?mode=rep">My Lead Management</Link>}
              {allocating ? <p role="status">{rosterError?"Rep list unavailable. Reload to try again.":!roster?"Checking available reps…":!roster.length?"No active reps have lead intake access.":"Choose an active rep and enter a handover note. The lead will be assigned when you save."}</p> : hostedReview && <p role="status">{repMode ? "Only active sales reps can save their own referrals and self-generated leads. Attachments and appointment booking are unavailable here." : "Shared lead creation for Management is unavailable."}</p>}
              <fieldset style={{border:0,margin:0,padding:0,minWidth:0,display:"contents"}} disabled={hostedReview && ((!repMode && !(allocating && roster?.length)) || saving || !!createdLeadId || !!notice)}>
              <div className={styles.cardHeading}>
                <div><span>Lead Details</span><h2>Tell Us About the Opportunity</h2></div>
                <i>01</i>
              </div>

              <div className={styles.fieldGrid}>
                <SelectField label="Lead Type" value={form.leadType} options={leadTypes} onChange={(value) => update("leadType", value)} />
                <SelectField label="Site Type" value={form.siteType} options={siteTypes} onChange={(value) => update("siteType", value)} />
                <SelectField label="System Type" value={form.systemType} options={systemTypes} onChange={(value) => update("systemType", value)} />
                <SelectField label="Appointment Type" value={form.appointmentType} options={appointmentTypes} onChange={(value) => update("appointmentType", value)} />

                <label className={styles.field}>
                  <span>Appointment Time/Date <em>Optional</em></span>
                  <input type="datetime-local" disabled={hostedReview} value={form.appointmentTimeDate} onChange={(event) => update("appointmentTimeDate", event.target.value)} />
                </label>
                <label className={`${styles.field} ${styles.wide}`}>
                  <span>Lead Notes<b aria-label="required">*</b></span>
                  <textarea value={form.leadNotes} onChange={(event) => update("leadNotes", event.target.value)} placeholder="What matters to this client? Add the context the next person will need." required />
                </label>
              </div>

              <div className={styles.sectionBreak}>
                <div><span>{form.siteType ? `${form.siteType} Client Details` : "Client Details"}</span><small>Keep the client easy to reach</small></div>
              </div>

              {!monday && !form.siteType && <div className={styles.contactPrompt}><b>Choose Site Type above.</b><span>We&apos;ll open the correct Residential or Commercial client fields for you.</span></div>}

              {form.siteType === "Commercial" && <div className={styles.fieldGrid}>
                <label className={styles.field}><span>Company Name <em>Optional</em></span><input value={form.companyName} onChange={(event) => update("companyName", event.target.value)} placeholder="Search the registered company name" /></label>
                <label className={styles.field}><span>Business Name <em>Optional</em></span><input value={form.businessName} onChange={(event) => update("businessName", event.target.value)} placeholder="Trading or business name" /></label>
                <label className={styles.field}><span>Industry <em>Optional</em></span><input value={form.industry} onChange={(event) => update("industry", event.target.value)} placeholder="Enter industry" /></label>
                <label className={styles.field}>
                  <span>Position <em>Optional</em></span>
                  <select value={form.position} onChange={(event) => update("position", event.target.value)}>
                    <option value="">Select position</option><option>Director</option><option>Owner</option><option>Partner</option><option>CEO</option><option>Sole Trader</option><option>Other</option>
                  </select>
                </label>
                <label className={`${styles.field} ${styles.wide}`}><span>ABN <em>Optional</em></span><input value={form.abn} onChange={(event) => update("abn", event.target.value)} placeholder="ABN autofill will connect to the approved business source" /></label>
              </div>}

              {(form.siteType||monday) && <div className={styles.contactFields}>
                <label className={`${styles.field} ${styles.wide}`}>
                  <span>Client Name<b aria-label="required">*</b></span>
                  <input type="search" value={form.clientName} onChange={(event) => updateClientName(event.target.value)} placeholder="Start typing the client name" required />
                  <small>We&apos;ll check existing client records before creating a new one.</small>
                </label>
                <label className={`${styles.field} ${styles.wide}`}>
                  <span>Location <em>Optional</em></span>
                  <input value={form.location} onChange={(event) => update("location", event.target.value)} placeholder="Search the site address" />
                </label>
                <label className={styles.field}><span>Suburb <em>Optional</em></span><input value={form.suburb} onChange={(event) => update("suburb", event.target.value)} placeholder="Suburb" /></label>
                <label className={styles.field}><span>Postcode <em>Optional</em></span><input inputMode="numeric" value={form.postcode} onChange={(event) => update("postcode", event.target.value)} placeholder="Postcode" /></label>
                <label className={styles.field}>
                  <span>Contact 1<b aria-label="required">*</b></span>
                  <input type="tel" value={form.contact1} onChange={(event) => update("contact1", event.target.value)} placeholder="Primary phone number" required aria-invalid={!contact1Valid} />
                  {!contact1Valid && <small className={styles.error}>Enter at least 8 digits.</small>}
                </label>
                <label className={styles.field}>
                  <span>Contact 2 <em>Optional</em></span>
                  <input type="tel" value={form.contact2} onChange={(event) => update("contact2", event.target.value)} placeholder="Second phone number" aria-invalid={!contact2Valid} />
                  {!contact2Valid && <small className={styles.error}>Enter at least 8 digits.</small>}
                </label>
                <label className={styles.field}>
                  <span>Email 1 <em>Optional</em></span>
                  <input type="email" value={form.email1} onChange={(event) => update("email1", event.target.value)} placeholder="Primary email address" aria-invalid={!email1Valid} />
                  {!email1Valid && <small className={styles.error}>Enter a valid email address.</small>}
                </label>
                <label className={styles.field}>
                  <span>Email 2 <em>Optional</em></span>
                  <input type="email" value={form.email2} onChange={(event) => update("email2", event.target.value)} placeholder="Second email address" aria-invalid={!email2Valid} />
                  {!email2Valid && <small className={styles.error}>Enter a valid email address.</small>}
                </label>
                <section className={`${styles.fileSection} ${styles.wide}`} aria-labelledby="upload-files-heading">
                  <div>
                    <span id="upload-files-heading">Upload Files <em>Optional</em></span>
                    <small>Filename must include the client&apos;s first name plus <b>bill</b> or <b>meter</b>.</small>
                  </div>
                  <label className={`${styles.fileDrop} ${!form.clientName.trim() ? styles.fileDropDisabled : ""}`}>
                    <input
                      type="file"
                      multiple
                      disabled={hostedReview || !form.clientName.trim()}
                      accept=".pdf,.jpg,.jpeg,.png,.heic"
                      onChange={(event) => { acceptFiles(event.currentTarget.files); event.currentTarget.value = ""; }}
                    />
                    <b>+ Choose Files</b>
                    <span>{form.clientName.trim() ? `Example: ${form.clientName.trim().split(/\s+/)[0]} bill.pdf` : "Enter Client Name first"}</span>
                  </label>
                  {files.length > 0 && <div className={styles.fileList}>{files.map((file) => <button key={`${file.name}-${file.size}`} type="button" onClick={() => setFiles((current) => current.filter((item) => item !== file))}><span>✓</span>{file.name}<b>×</b></button>)}</div>}
                  {fileError && <p className={styles.fileError}>{fileError}</p>}
                </section>
              </div>}

              {repMode && !monday && <div className={styles.success}><b>✓</b><div><strong>{hostedReview ? "The signed-in rep owns this lead." : "This lead will be allocated to Jack automatically."}</strong><span>Reps can create only their own Self Generated or Referral leads. Lead Owner is assigned by the system and cannot be changed here.</span></div></div>}
              <div className={styles.fieldGrid}><SelectField label="Lead Source" value={form.leadSource} options={monday ? (monday.source?[monday.source]:[]) : repMode && !createdLeadId ? repLeadSources : leadSources} onChange={(value) => update("leadSource", value)} /></div>

              {allocating && <div className={styles.fieldGrid}>
                <label>Assign to rep *
                  <select required value={recipient} onChange={e=>setRecipient(e.target.value)}>
                    <option value="">Select an active rep</option>
                    {roster?.map(r=><option key={r.selection} value={r.selection}>{r.name}</option>)}
                  </select>
                </label>
                <label>Handover note *
                  <textarea required maxLength={500} value={handover} onChange={e=>setHandover(e.target.value)} />
                </label>
              </div>}
              </fieldset>
              {repMode && createdLeadId && handover && <p><strong>Handover note</strong> {handover}</p>}
              {notice && <p role="alert">{notice}</p>}
              {lookupError && <p role="alert">{lookupError}</p>}
              {monday && <p role="status">{monday.status} · Lead Source · {monday.source??"Not recorded"} · Lead Received · {monday.received??"Not recorded"}</p>}
              {hostedReview && createdLeadId && !submitted && <p role="status">Original lead · {createdLeadId} · CID-{createdLeadId.slice(3)} · Read only</p>}
              {hostedReview && submitted && <p role="status">{allocating?"Created and assigned to "+roster?.find(r=>r.selection===recipient)?.name+" ·":"Saved and reopened"} {createdLeadId} · CID-{createdLeadId.slice(3)}</p>}
              {attempted && !formReady && <div className={styles.formError}>Complete the required fields and fix the highlighted contact details.</div>}
              {!hostedReview && submitted && <div className={styles.success}><b>✓</b><div><strong>{`Lead created for review · ${createdLeadId}`}</strong><span>{repMode ? <>This lead now appears in My Lead Management on this device. <Link href={`/rep-leads?leadId=${encodeURIComponent(createdLeadId)}`}>Open the lead →</Link> Shared CRM saving and file uploads are still pending connection.</> : <>Saved on this device. The Admin and Manager inboxes show this lead. Saving to the live CRM will be connected after approval. In the live CRM, the number stays fixed while PL changes to NL, AL, DEAL or DC. <Link href={`/reactivation?leadId=${encodeURIComponent(createdLeadId)}`}>Allocate the lead →</Link></>}</span></div></div>}

              <div className={styles.actions}>
                <button type="button" className={styles.secondary} disabled={saving || !!notice} onClick={() => { attempt.current=""; setRecipient(""); setHandover(""); setForm(initialForm); setAttempted(false); setSubmitted(false); setCreatedLeadId("");setMonday(null); setFiles([]); setFileError(""); }}>Clear</button>
                <div className={styles.leadId} aria-label={hostedReview || repMode ? "Lead ID assigned on creation" : `Lead ID ${previewLeadReference}`}><span>Lead ID</span><strong>{createdLeadId || (hostedReview || repMode ? "Assigned on creation" : previewLeadReference)}</strong></div>
                <button type="submit" className={styles.primary} disabled={saving || (hostedReview && !repMode && !(allocating && recipient && handover.trim())) || Boolean(createdLeadId) || submitted}>{saving ? "Saving…" : notice ? "Retry save" : allocating ? "Create and assign" : "Create Lead"} <b>→</b></button>
              </div>
            </form>

            <aside className={styles.sideColumn}>
              <section className={styles.nextCard}>
                <span>Your Next Move</span>
                <h2>Make the First Contact Count.</h2>
                <p>Once the lead is created, you&apos;ll have a clean starting point for appointments, follow-ups and the customer journey.</p>
                <ul>
                  <li className={form.clientName ? styles.done : ""}><i>{form.clientName ? "✓" : "1"}</i>Client identified</li>
                  <li className={form.systemType ? styles.done : ""}><i>{form.systemType ? "✓" : "2"}</i>Opportunity understood</li>
                  <li className={form.contact1 ? styles.done : ""}><i>{form.contact1 ? "✓" : "3"}</i>Contact path ready</li>
                </ul>
              </section>

              <section className={styles.activityCard}>
                <div className={styles.activityTitle}><i>↗</i><div><span>Activity Log</span><h2>Every Contact, One Timeline.</h2></div></div>
                <p>Calls and contact activity will appear here automatically when the approved PABX or SIP connection is switched on.</p>
                <div className={styles.integrationStatus}><i /><span><strong>Integration prepared</strong><small>Connection details still to be confirmed</small></span></div>
              </section>
            </aside>
          </div>
        </div>
      </section>
    </main>
  );
}
