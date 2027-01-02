"use client";

import Image from "next/image";
import Link from "@/components/review-link";
import { CrmSidebarNav } from "@/components/crm-sidebar-nav";
import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { CLIENT_TYPE_LABEL, LEAD_TYPE_LABEL, clientTypes, getLeadSourceType, isSelfGeneratedLeadSource, selfGeneratedLeadTypes, SELF_GENERATED_LEAD_SOURCE, preferredContactMethods, resolveLeadPrerequisites, type LeadSummary } from "@/lib/leads/lead-management";
import { contractSystemTypes } from "@/lib/product-system-groups.mjs";
import { LocationField } from "./location-field";
import { reserveRepNumber } from "@/lib/leads/rep-numbering";
import { appendCreatedRepLead, appendLeadWorkEntry } from "@/lib/leads/rep-workspace-storage";
import { previewRepName } from "@/lib/reactivation";
import styles from "./lead-creation.module.css";

const projectTypes = ["New Site", "Existing PV", "ADD PV", "New Construction", "Not Given"];
const appointmentTypes = ["Phone Consultation", "Site Consultation", "Both Phone + Visit", "Not Given"];
const leadSources = [
  "Internet - Solar Choice",
  "Internet - Energy Smart",
  "Yello - Internal",
  "Yello - Referral",
  SELF_GENERATED_LEAD_SOURCE,
  "Advert - Newspaper",
  "Advert - SEO",
  "Advert - Meta Ad",
  "Call Centre - 1",
  "Call Centre - 2",
];
const repLeadSources = [SELF_GENERATED_LEAD_SOURCE];

type FormState = {
  leadType: string;
  leadRelationship: string;
  siteType: string;
  systemType: string;
  appointmentType: string;
  appointmentTimeDate: string;
  leadNotes: string;
  clientName: string;
  companyName: string;
  businessName: string;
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
  billAmount: string;
  preferredContactMethod: string;
};

const initialForm: FormState = {
  leadType: "",
  leadRelationship: "",
  siteType: "",
  systemType: "",
  appointmentType: "",
  appointmentTimeDate: "",
  leadNotes: "",
  clientName: "",
  companyName: "",
  businessName: "",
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
  billAmount: "",
  preferredContactMethod: "",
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
  options: readonly string[];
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
  const [reviewOpen, setReviewOpen] = useState(false);
  const reviewDialog = useRef<HTMLDialogElement>(null);
  const [submitted, setSubmitted] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [fileError, setFileError] = useState("");
  const [repMode, setRepMode] = useState(false);
  const [rep, setRep] = useState("Jack");
  const [createdLeadId, setCreatedLeadId] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("mode") === "rep") {
      setRepMode(true);
      setRep(previewRepName(params.get("rep")));
    }
  }, []);

  const update = (field: keyof FormState, value: string) => {
    setSubmitted(false);
    setForm((current) => ({
      ...current,
      [field]: value,
      ...(field === "leadSource" && value !== current.leadSource ? { leadRelationship: "" } : {}),
    }));
  };

  useEffect(() => { if (reviewOpen) reviewDialog.current?.showModal(); }, [reviewOpen]);

  const requiredReady = useMemo(() => [
    form.leadType,
    form.appointmentType,
    form.leadNotes.trim(),
    form.clientName.trim(),
    form.siteType !== "Commercial" || form.position.trim(),
    form.contact1.trim(),
    repMode ? form.leadSource === SELF_GENERATED_LEAD_SOURCE : leadSources.includes(form.leadSource),
  ].every(Boolean), [form, repMode]);

  const email1Valid = !form.email1 || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email1);
  const email2Valid = !form.email2 || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email2);
  const contact1Valid = !form.contact1 || form.contact1.replace(/\D/g, "").length >= 8;
  const contact2Valid = !form.contact2 || form.contact2.replace(/\D/g, "").length >= 8;
  const billAmountValid = !form.billAmount || /^(?:\d+(?:\.\d{1,2})?|\.\d{1,2})$/.test(form.billAmount) && Number.isFinite(Number(form.billAmount));
  const preferredContactReady = form.preferredContactMethod !== "Email" || Boolean(form.email1.trim() || form.email2.trim());
  const prerequisites = resolveLeadPrerequisites(form);
  const formReady = prerequisites && preferredContactReady && requiredReady && email1Valid && email2Valid && contact1Valid && contact2Valid && billAmountValid;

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

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAttempted(true);
    if (formReady && !createdLeadId) setReviewOpen(true);
  };

  const savingLead = useRef(false);
  const confirmLead = async () => {
    if (!reviewOpen || !prerequisites || !formReady || createdLeadId) return;
    if (savingLead.current) return;
    savingLead.current = true;
    try {
      const createdAt = new Date();
      const key = crypto.randomUUID();
      const id = repMode ? await reserveRepNumber("L", key, rep, createdAt.toISOString()) : "LOCAL-" + key;
      const lead: LeadSummary = {
        id,
        leadCost: 0,
        leadOwner: repMode ? rep : "Unassigned",
        leadStatus: "New Lead",
        leadType: form.leadType,
        ...prerequisites,
        leadSource: form.leadSource,
        clientName: form.clientName.trim(),
        location: [form.location.trim(), form.suburb.trim(), form.postcode.trim()].filter(Boolean).join(", "),
        streetAddress: form.location.trim() || undefined,
        suburb: form.suburb.trim() || undefined,
        postcode: form.postcode.trim() || undefined,
        ...(form.siteType === "Commercial" && {
          companyName: form.companyName.trim() || undefined,
          businessName: form.businessName.trim() || undefined,
          position: form.position || undefined,
          abn: form.abn.trim() || undefined,
        }),
        appointmentType: form.appointmentType,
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
        contact2: form.contact2.trim() || undefined,
        email2: form.email2.trim() || undefined,
        preferredContactMethod: preferredContactMethods.find(method => method === form.preferredContactMethod),
        billAmount: form.billAmount ? Number(form.billAmount) : undefined,
        documentsGiven: files.length,
        documentNames: files.map(file => file.name),
      };
      appendCreatedRepLead(lead);
      appendLeadWorkEntry({ id: crypto.randomUUID(), leadId: id, createdAt: createdAt.toISOString(), kind: "Created", actor: repMode ? rep : "Management", detail: `Lead created by ${repMode ? rep : "Management"} · ${form.leadSource} · ${prerequisites.leadRelationship}` });
      reviewDialog.current?.close();
      setCreatedLeadId(id);
      setSubmitted(true);
    } catch { setFileError("Could not save the lead on this device. Please retry."); reviewDialog.current?.close(); }
    finally { savingLead.current = false; }
  };

  return (
    <main className={styles.appShell}>
      <aside className={styles.sidebar}>
        <div className={styles.logoWrap}>
          <Image src="/yello-energy-group-logo.jpg" alt="Yello Energy Group" width={529} height={139} priority />
        </div>
        <CrmSidebarNav active="lead-creation" view={repMode ? "rep" : "management"} previewRep={repMode ? rep : undefined} />
        <div className={styles.userCard}>
          <b>{repMode ? rep.slice(0, 1) : "M"}</b><div><strong>{repMode ? rep : "Management"}</strong><span>{repMode ? "Sales Representative" : "Company View"}</span></div>
        </div>
      </aside>

      <section className={styles.workspace}>
        <header className={styles.topbar}><div><span>Sales Matrix</span><strong>Lead Form</strong></div></header>

        <div className={styles.content}>
          <section data-crm-hero className={`crm-workspace-hero ${styles.hero}`}>
            <div><h1>Lead Form</h1><p>Required fields are marked *</p></div>
          </section>

          <form className={styles.formLayout} onSubmit={submit} noValidate>
            <section className={styles.formSection} aria-labelledby="lead-details-heading">
              <h2 id="lead-details-heading">Lead Details</h2>
              <div className={styles.fieldGrid}>
                <SelectField label="Lead Source" value={form.leadSource} options={repMode ? repLeadSources : leadSources} onChange={(value) => update("leadSource", value)} />
                {isSelfGeneratedLeadSource(form.leadSource)
                  ? <SelectField label={LEAD_TYPE_LABEL} value={form.leadRelationship} options={selfGeneratedLeadTypes} onChange={(value) => update("leadRelationship", value)} />
                  : <label className={styles.field}><span>{LEAD_TYPE_LABEL}</span><input readOnly
                      value={getLeadSourceType(form.leadSource) ?? ""} placeholder="Select Lead Source first" /></label>}
                <SelectField label={CLIENT_TYPE_LABEL} value={form.siteType} options={clientTypes} onChange={(value) => update("siteType", value)} />
                <SelectField label="Appointment Type" value={form.appointmentType} options={appointmentTypes} onChange={(value) => update("appointmentType", value)} />
                <label className={styles.field}>
                  <span>Appointment Date <em>Optional</em></span>
                  <input type="datetime-local" value={form.appointmentTimeDate} onChange={(event) => update("appointmentTimeDate", event.target.value)} />
                </label>
                <label className={styles.field}>
                  <span>Bill Amount <em>Optional</em></span>
                  <input type="number" min="0" step="0.01" inputMode="decimal" placeholder="AUD" value={form.billAmount} onChange={event => update("billAmount", event.target.value)} aria-invalid={!billAmountValid} />
                  {!billAmountValid && <small className={styles.error}>Enter a non-negative amount with up to two decimal places.</small>}
                </label>
              </div>
            </section>

            {form.siteType && <>
              <section className={styles.formSection} aria-labelledby="client-details-heading">
                <h2 id="client-details-heading">Client Details</h2>
                <div className={styles.fieldGrid}>
                  <label className={`${styles.field} ${styles.wide}`}>
                    <span>Client Name<b aria-label="required">*</b></span>
                    <input value={form.clientName} onChange={(event) => updateClientName(event.target.value)} autoComplete="name" placeholder={form.siteType === "Commercial" ? "Contact person’s preferred name" : "Preferred client name"} required />
                  </label>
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
                  <div className={styles.wide}><SelectField label="Preferred Contact Method" value={form.preferredContactMethod} options={preferredContactMethods} onChange={(value) => update("preferredContactMethod", value)} required={false} />
                    {!preferredContactReady && <small className={styles.error}>Enter an email address for the preferred contact method.</small>}
                  </div>
                </div>
              </section>

              {form.siteType === "Commercial" && <section className={styles.formSection} aria-labelledby="business-details-heading">
                <h2 id="business-details-heading">Business Details</h2>
                <div className={styles.fieldGrid}>
                  <label className={styles.field}><span>Company Name <em>Optional</em></span><input value={form.companyName} onChange={(event) => update("companyName", event.target.value)} placeholder="Registered company name" /></label>
                  <label className={styles.field}><span>Business Name <em>Optional</em></span><input value={form.businessName} onChange={(event) => update("businessName", event.target.value)} placeholder="Trading or business name" /></label>
                  <label className={styles.field}><span>ABN <em>Optional</em></span><input value={form.abn} onChange={(event) => update("abn", event.target.value)} inputMode="numeric" placeholder="Enter ABN" /></label>
                  <label className={styles.field}>
                    <span>Position <b aria-label="required">*</b></span>
                    <select required value={form.position} onChange={(event) => update("position", event.target.value)}>
                      <option value="">Select position</option><option>Director</option><option>Owner</option><option>Partner</option><option>CEO</option><option>Sole Trader</option><option>Other</option>
                    </select>
                  </label>
                </div>
              </section>}

              <section className={styles.formSection} aria-labelledby="site-details-heading">
                <h2 id="site-details-heading">Site Details</h2>
                <div className={styles.fieldGrid}>
                  <LocationField value={form.location} onChange={(value) => update("location", value)} onSelect={address => {
                    setSubmitted(false);
                    setForm(current => ({ ...current, location: address.street, suburb: address.suburb, postcode: address.postcode }));
                  }} />
                  <label className={styles.field}><span>Suburb <em>Optional</em></span><input value={form.suburb} onChange={(event) => update("suburb", event.target.value)} placeholder="Suburb" /></label>
                  <label className={styles.field}><span>Postcode <em>Optional</em></span><input inputMode="numeric" value={form.postcode} onChange={(event) => update("postcode", event.target.value)} placeholder="Postcode" /></label>
                  <SelectField label="Project Type" value={form.leadType} options={projectTypes} onChange={(value) => update("leadType", value)} />
                  <SelectField label="System Type" value={form.systemType} options={contractSystemTypes} onChange={(value) => update("systemType", value)} />
                </div>
              </section>

              <section className={styles.formSection} aria-labelledby="notes-heading">
                <h2 id="notes-heading">Lead Notes</h2>
                <div className={styles.fieldGrid}>
                  <div className={styles.field + " " + styles.wide}>
                    <textarea aria-labelledby="notes-heading" value={form.leadNotes} onChange={(event) => update("leadNotes", event.target.value)} placeholder="What matters to this client? Add the context the next person will need." required />
                  </div>
                </div>
              </section>

              <section className={styles.formSection} aria-labelledby="documents-heading">
                <h2 id="documents-heading">Documents</h2>
                <div className={styles.fileSection}>
                  <div>
                    <span>Upload Files <em>Optional</em></span>
                    <small>Filename must include the client&apos;s first name plus <b>bill</b> or <b>meter</b>.</small>
                  </div>
                  <label className={`${styles.fileDrop} ${!form.clientName.trim() ? styles.fileDropDisabled : ""}`}>
                    <input
                      type="file"
                      multiple
                      disabled={!form.clientName.trim()}
                      accept=".pdf,.jpg,.jpeg,.png,.heic"
                      onChange={(event) => { acceptFiles(event.currentTarget.files); event.currentTarget.value = ""; }}
                    />
                    <b>+ Choose Files</b>
                    <span>{form.clientName.trim() ? `Example: ${form.clientName.trim().split(/\s+/)[0]} bill.pdf` : "Enter Client Name first"}</span>
                  </label>
                  {files.length > 0 && <div className={styles.fileList}>{files.map((file) => <button key={`${file.name}-${file.size}`} type="button" onClick={() => setFiles((current) => current.filter((item) => item !== file))}><span>✓</span>{file.name}<b>×</b></button>)}</div>}
                  {fileError && <p className={styles.fileError}>{fileError}</p>}
                </div>
              </section>

              <div className={styles.formSection}>
                {repMode && <div className={styles.success}><b>✓</b><div><strong>This lead will be allocated to {rep} automatically.</strong><span>Rep-created leads use Self Generated as their Lead Source. Lead Owner is assigned by the system and cannot be changed here.</span></div></div>}

                {attempted && !formReady && <div className={styles.formError}>Complete the required fields and fix any errors.</div>}
                {submitted && <div className={styles.success}><b>✓</b><div><strong>{`Lead created for review · ${repMode ? createdLeadId : "Awaiting allocation"}`}</strong><span>{repMode ? <>This lead now appears in your Lead Management on this device. <Link href={`/rep-leads?${new URLSearchParams({ rep, leadId: createdLeadId })}`}>Open in Lead Management →</Link> Shared CRM saving and file uploads are still pending connection.</> : <>Saved on this device. The Admin and Manager inboxes show this lead. Saving to the live CRM will be connected after approval. The rep lead number is issued on allocation. <Link href={`/reactivation?leadId=${encodeURIComponent(createdLeadId)}`}>Allocate the lead →</Link></>}</span></div></div>}

                <div className={styles.actions}>
                  <div className={styles.leadId}><span>Lead ID</span><strong>{repMode ? createdLeadId || "Assigned on creation" : "Assigned on allocation"}</strong></div>
                  <button type="button" className={styles.secondary} onClick={() => { setForm(initialForm); setAttempted(false); setSubmitted(false); setCreatedLeadId(""); setFiles([]); setFileError(""); }}>Clear</button>
                  <button type="submit" className={styles.primary} disabled={Boolean(createdLeadId) || submitted}>Review Lead <b>→</b></button>
                </div>
              </div>
            </>}
          </form>
          {reviewOpen && <dialog className={styles.reviewDialog} ref={reviewDialog} aria-labelledby="lead-review-title" onClose={() => setReviewOpen(false)}>
            <h2 id="lead-review-title">Confirm Lead Submission</h2>
            <dl>
              <div><dt>Client Name</dt><dd>{form.clientName}</dd></div>
              <div><dt>Lead Source</dt><dd>{form.leadSource}</dd></div>
              <div><dt>Lead Type</dt><dd>{prerequisites?.leadRelationship}</dd></div>
              <div><dt>Client Type</dt><dd>{form.siteType}</dd></div>
            </dl>
            <div className={styles.actions}>
              <button type="button" className={styles.secondary} onClick={() => reviewDialog.current?.close()}>Back to edit</button>
              <button type="button" className={styles.primary} onClick={confirmLead}>Confirm and create lead</button>
            </div>
          </dialog>}
        </div>
      </section>
    </main>
  );
}
