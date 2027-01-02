"use client";

import { useEffect, useState } from "react";
import { readClientFiles, saveClientFiles } from "@/lib/client-document-files";
import type { FoundationProfile } from "@/lib/client-foundation";
import { contractSystemTypes, getProductGroupsForSystemType } from "@/lib/product-system-groups.mjs";
import { orderDocumentRequirements, dealFileKey, documentTypeRules, type DocumentType } from "@/lib/order-document-types";
import styles from "./deals.module.css";

export function DealAttachments({dealId,profile,profileHref}: {dealId:string;profile?:FoundationProfile;profileHref?:string}) {
  const owner = dealFileKey(dealId);
  const [category,setCategory] = useState<DocumentType | "">("");
  const [files,setFiles] = useState<{name:string; label:string}[]>([]);
  const [status,setStatus] = useState("");
  const [saving,setSaving] = useState(false);
  const [revision,setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    readClientFiles(owner).then(rows => { if (active) setFiles(rows.filter(row => row.file.size > 0)); })
      .catch(() => { if (active) setStatus("Could not load the attachments."); });
    return () => { active = false; };
  }, [owner,revision]);
  const system = contractSystemTypes.find(type => type === profile?.systemType);
  const { requiredDocumentTypes } = orderDocumentRequirements({
    pvSold: system ? getProductGroupsForSystemType(system).pv : false,
    commercial: profile?.siteType === "Commercial",
    complex: profile?.complexInstallation === "Yes",
    strataManaged: Boolean(profile?.buildingType && !profile.buildingType.split(", ").includes("Torrens Title") && profile.strataManagedChoice === "Yes")
  });
  const missing = requiredDocumentTypes.filter(type => !files.some(file => file.label === type));
  const incomplete = !system || !profile?.siteType || !profile.complexInstallation || !profile.buildingType ||
    (!profile.buildingType.split(", ").includes("Torrens Title") && !profile.strataManagedChoice);
  async function attach(selected: File[]) {
    if (!category || !selected.length) return;
    if (selected.some(file => !file.size)) { setStatus("Choose a non-empty file."); return; }
    setSaving(true);
    try {
      await saveClientFiles(selected.map(file => ({clientId:owner, label:category, name:file.name, file})));
      setRevision(value => value + 1);
      setStatus("Attached to this deal.");
      window.localStorage.setItem(owner,new Date().toISOString());
    } catch { setStatus("Could not save the attachments. Please try again."); }
    finally { setSaving(false); }
  }
  return <section className={styles.dealAttachments} id="deal-attachments">
    <h3>Deal attachments</h3>
    <div style={{width:"100%"}}>
      {incomplete && <p>Complete Client Profile to check which additional documents apply.</p>}
      {missing.length ? <span>Outstanding documents: {missing.join(", ")}. </span> : !incomplete && <span>Required documents attached. </span>}
      {profileHref && <a href={profileHref} target="_blank" rel="noopener noreferrer">Open Client Profile</a>}
    </div>
    <label>Document type<select value={category} onChange={event => setCategory(event.target.value as DocumentType | "")}>
      <option value="">Choose document type</option>
      {documentTypeRules.map(type => <option value={type.label} key={type.label}>{type.label === "Signed Contract" ? "Signed Sales Contract" : type.label}</option>)}
    </select></label>
    <label>Attach files<input type="file" multiple disabled={!category || saving} onChange={event => {
      const selected = Array.from(event.currentTarget.files ?? []);
      event.currentTarget.value = "";
      void attach(selected);
    }}/></label>
    <span role="status">{status}</span>
    {files.length > 0 && <ul>{files.map(file => <li key={file.label+":"+file.name}>{file.label} · {file.name}</li>)}</ul>}
  </section>;
}
