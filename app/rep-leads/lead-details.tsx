"use client";

import { createPortal } from "react-dom";
import { attributedLeadWorkEntries, loadLeadWorkEntries, uniqueLeadWorkEntries, type AttributedLeadWorkEntry } from "@/lib/leads/rep-workspace-storage";
import { crmDateFormatter } from "@/lib/crm-date.mjs";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { clientProfileStorageKey, readSavedProfiles, type FoundationProfile } from "@/lib/client-foundation";
import { contractSystemTypes } from "@/lib/product-system-groups.mjs";
import {
  CLIENT_TYPE_LABEL, LEAD_TYPE_LABEL, clientTypes, getLeadSourceType, isSelfGeneratedLeadSource, selfGeneratedLeadTypes, resolveLeadPrerequisites, type LeadSiteType, type LeadSummary,
} from "@/lib/leads/lead-management";
import styles from "./rep-leads.module.css";

export type LeadPrerequisites = NonNullable<ReturnType<typeof resolveLeadPrerequisites>>;

const fields = [
  { key: "leadRelationship", label: LEAD_TYPE_LABEL, options: selfGeneratedLeadTypes },
  { key: "siteType", label: CLIENT_TYPE_LABEL, options: clientTypes },
  { key: "systemType", label: "System Type", options: contractSystemTypes },
] as const;

const appointmentDate = crmDateFormatter({
  dateStyle: "medium", timeStyle: "short", timeZone: "Australia/Sydney",
});
const money = new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD" });

export function leadDetailsChanges(lead: LeadSummary, values: LeadPrerequisites) {
  return fields.filter(({ key }) => lead[key] !== values[key]).map(({ key, label }) => ({
    label, before: lead[key] || "Not recorded", after: values[key],
  }));
}

export function LeadDetailsGroup({ title, rows }: { title: string; rows: readonly (readonly [string, ReactNode])[] }) {
  return <section className={styles.intakeGroup}>
    <h4>{title}</h4>
    <dl>{rows.map(([label, value]) => {
      const missing = value == null || (typeof value === "string" && (!value.trim() || /^not recorded$/i.test(value.trim())));
      return <div key={label}><dt>{label}</dt><dd>{missing ? <span className={styles.missingDetail} aria-label="Not recorded">—</span> : value}</dd></div>;
    })}</dl>
  </section>;
}

type SavedClientDetails = FoundationProfile & {
  preferredName?: string;
  siteType?: LeadSiteType;
  systemType?: string;
  siteInstructions?: string;
};

export function useSavedClientDetails(leadId: string) {
  const [profile, setProfile] = useState<SavedClientDetails>();
  useEffect(() => {
    const refresh = () => setProfile(readSavedProfiles<SavedClientDetails>().find(saved => saved.leadId === leadId));
    const onStorage = (event: StorageEvent) => {
      if (!event.key || event.key === clientProfileStorageKey) refresh();
    };
    refresh();
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", refresh);
    };
  }, [leadId]);
  return profile?.leadId === leadId ? profile : undefined;
}

export function LeadPrerequisitesEditor({ lead, onSave, onCancel }: {
  lead: LeadSummary;
  onSave: (values: LeadPrerequisites) => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState<Record<keyof LeadPrerequisites, string>>(() => ({
    leadRelationship: getLeadSourceType(lead.leadSource, lead.leadRelationship) ?? "",
    siteType: lead.siteType || "", systemType: lead.systemType || "",
  }));
  const [review, setReview] = useState<LeadPrerequisites | null>(null);
  const ready = resolveLeadPrerequisites({ ...draft, leadSource: lead.leadSource });
  const changes = review ? leadDetailsChanges(lead, review) : [];
  return <div className={styles.leadRequirements}>
    {!resolveLeadPrerequisites(lead) && <p className={styles.intakeNotice}>Confirm System Type, Lead Type and Client Type before qualifying.</p>}
    <form className={styles.intakeEditor} onSubmit={event => {
      event.preventDefault();
      if (review) {
        onSave(review);
      } else if (ready && leadDetailsChanges(lead, ready).length) setReview(ready);
    }}>
      {review ? <dl className={styles.intakeReview}>{changes.map(({ label, before, after }) =>
        <div key={label}><dt>{label}</dt><dd>{before} → {after}</dd></div>,
      )}</dl> : <div className={styles.leadWorkFields}>{fields.map(({ key, label, options }) =>
        <label key={key}><span>{label}</span>{key === "leadRelationship" && !isSelfGeneratedLeadSource(lead.leadSource)
          ? <input readOnly value={draft[key] || "—"} />
          : <select value={draft[key]} required
          onChange={event => setDraft({ ...draft, [key]: event.target.value })}>
          <option value="">Select {label.toLowerCase()}</option>{options.map(option => <option key={option}>{option}</option>)}
        </select>}</label>,
      )}</div>}
      <div className={styles.intakeEditActions}>
        <button type="button" className={styles.boardAction} onClick={() => {
          if (review) setReview(null);
          else onCancel();
        }}>{review ? "Back to edit" : "Cancel"}</button>
        <button type="submit" className={`${styles.boardAction} ${styles.intakePrimary}`}
          disabled={!ready || !leadDetailsChanges(lead, ready).length}>{review ? "Confirm Lead Details" : "Review changes"}</button>
      </div>
    </form>
  </div>;
}

function LeadDetails({ lead, originalLeadNotes, profile }: {
  lead: LeadSummary;
  originalLeadNotes?: string;
  profile?: SavedClientDetails;
}) {
  const leadType = getLeadSourceType(lead.leadSource, lead.leadRelationship);
  const bookedAt = lead.bookDateTime ? Date.parse(lead.bookDateTime) : NaN;
  const siteType = profile?.siteType || lead.siteType;
  const documents = lead.documentNames?.length ? lead.documentNames.join(", ")
    : lead.documentsGiven ? lead.documentsGiven + (lead.documentsGiven === 1 ? " document recorded" : " documents recorded") : undefined;

  return <section className={styles.intake} aria-labelledby="prospect-lead-details">
    <header><h3 id="prospect-lead-details">Client Details</h3></header>
    <div className={styles.intakeGrid}>
      <LeadDetailsGroup title="Lead & Appointment" rows={[
        ["Lead ID", lead.leadNumber ?? lead.id], ["Lead Source", lead.leadSource], [LEAD_TYPE_LABEL, leadType],
        [CLIENT_TYPE_LABEL, siteType], ["Appointment Type", lead.appointmentType],
        ["Appointment Date", Number.isFinite(bookedAt) ? appointmentDate.format(bookedAt) : undefined],
      ]} />
      <LeadDetailsGroup title="Client & Contact" rows={[
        ["Preferred Name", profile?.preferredName || lead.clientName], ["Contact 1", profile?.phone || lead.contact], ["Contact 2", lead.contact2],
        ["Email 1", profile?.email || lead.email], ["Email 2", lead.email2], ["Preferred Contact Method", lead.preferredContactMethod],
        ...(siteType === "Commercial" ? [
          ["Company Name", lead.companyName], ["Business Name", lead.businessName],
          ["ABN", lead.abn], ["Position", lead.position],
        ] as const : []),
      ]} />
      <LeadDetailsGroup title="Site & System" rows={[
        ["Location", profile?.address || lead.streetAddress || lead.location], ["Suburb", profile?.suburb || lead.suburb], ["Postcode", profile?.postcode || lead.postcode],
        ["Project Type", lead.leadType], ["System Type", profile?.systemType || lead.systemType],
        ["NMI", profile?.nmi], ["Grid Provider", profile?.gridProvider], ["Phase Type", profile?.phaseType], ["Height", profile?.height],
        ["Bill Amount", lead.billAmount === undefined ? undefined : money.format(lead.billAmount)],
      ]} />
      <LeadDetailsGroup title="Notes & Documents" rows={[
        ["Lead Notes", originalLeadNotes ?? lead.leadNotes], ["Documents", documents], ["Site Instructions", profile?.siteInstructions],
      ]} />
    </div>
  </section>;
}

export function LeadDetailsPopup({ lead, originalLeadNotes, showLeadPreview = false }: { lead: LeadSummary; originalLeadNotes?: string; showLeadPreview?: boolean }) {
  const [notes, setNotes] = useState<AttributedLeadWorkEntry[]>([]);
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useId();
  const profile = useSavedClientDetails(lead.id);

  useEffect(() => {
    if (open) dialog.current?.showModal();
  }, [open]);

  return <>
    <button type="button" className={styles.boardAction} aria-haspopup="dialog" onClick={() => {
      if (showLeadPreview) {
        const entries = loadLeadWorkEntries().filter(entry => entry.leadId === lead.id && entry.kind === "Note" && entry.actor !== "System" && !entry.detail.startsWith("Lead Details updated · "));
        setNotes(attributedLeadWorkEntries(uniqueLeadWorkEntries(entries)).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)));
      }
      setOpen(true);
    }}>{showLeadPreview ? lead.leadNumber ?? lead.id : "View Client Details"}</button>
    {open && createPortal(<dialog ref={dialog} className={styles.intakeDialog} aria-labelledby={heading} onClose={() => setOpen(false)}>
      <header>
        <h2 id={heading}>{profile?.preferredName || lead.clientName}</h2>
        <button type="button" className={styles.boardAction} onClick={() => dialog.current?.close()}>Close</button>
      </header>
      <LeadDetails lead={lead} originalLeadNotes={originalLeadNotes} profile={profile} />
      {showLeadPreview && <section className={styles.previewNotes} aria-label="Saved lead notes">
        <h3>Saved Notes ({notes.length})</h3>
        {notes.length ? <ol className={styles.savedNotes}>{notes.map(note => <li key={note.id}>
          <strong>{note.actor}</strong> · <time dateTime={note.createdAt}>{crmDateFormatter({ dateStyle: "medium", timeStyle: "short" }).format(new Date(note.createdAt))}</time>
          {note.contactMethod && <span> · {note.contactMethod}</span>}
          <p className={styles.savedNoteText}>{note.detail}</p>
        </li>)}</ol> : <p>No saved notes for this lead.</p>}
      </section>}
    </dialog>, document.body)}
  </>;
}
