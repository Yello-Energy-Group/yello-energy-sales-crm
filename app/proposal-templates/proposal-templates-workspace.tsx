"use client";

import Image from "next/image";
import Link from "@/components/review-link";
import { useState } from "react";
import { CrmSidebarNav } from "@/components/crm-sidebar-nav";
import { assessmentProposalPages, proposalTemplates, type ProposalTemplate } from "@/lib/proposal-templates";
import styles from "./proposal-templates.module.css";

export default function ProposalTemplatesWorkspace({ initialView }: { initialView: "rep" | "management" }) {
  const [view, setView] = useState(initialView);
  const [template, setTemplate] = useState<ProposalTemplate>(proposalTemplates[0]);
  const [proposalView, setProposalView] = useState(proposalTemplates[0].views[0]);
  const [assessmentPages, setAssessmentPages] = useState<string[]>(proposalTemplates[0].defaultAssessmentPages);
  const [activePage, setActivePage] = useState(proposalTemplates[0].corePages[0]);

  const selectTemplate = (next: ProposalTemplate) => {
    setTemplate(next);
    setProposalView(next.views[0]);
    setAssessmentPages(next.defaultAssessmentPages);
    setActivePage(next.corePages[0]);
  };

  const toggleAssessmentPage = (page: string) => {
    setAssessmentPages((current) => current.includes(page) ? current.filter((item) => item !== page) : [...current, page]);
  };

  const pageOrder = [...template.corePages.slice(0, 3), ...assessmentPages, ...template.corePages.slice(3)];

  return <main className={styles.app}>
    <aside className={styles.sidebar}><div className={styles.logo}><Image src="/yello-energy-group-logo.jpg" alt="Yello Energy Group" width={529} height={139} priority /></div><CrmSidebarNav active={view === "rep" ? "site-assessment" : "proposal-templates"} view={view} /></aside>
    <section className={styles.workspace}>
      <header className={styles.topbar}><div><span>DEAL MANAGEMENT</span><strong>Proposal Template Library</strong></div><div className={styles.switch}><button className={view === "rep" ? styles.active : ""} onClick={() => setView("rep")}>Rep view</button><button className={view === "management" ? styles.active : ""} onClick={() => setView("management")}>Management</button></div></header>
      <div className={styles.content}>
        <section className={styles.hero}><div><span>ONE CONTROLLED CLIENT EXPERIENCE</span><h1>Choose the right story for the client.</h1><p>Core proposal pages remain controlled. Reps can add approved assessment images that support the conversation.</p></div><aside><strong>{proposalTemplates.length}</strong><span>Approved templates</span><small>Default template always available</small></aside></section>

        <section className={styles.templateStrip} aria-label="Proposal templates">{proposalTemplates.map((item) => <button key={item.id} className={template.id === item.id ? styles.selectedTemplate : ""} onClick={() => selectTemplate(item)}><span>{item.id === "default" ? "DEFAULT" : item.detail.toUpperCase()}</span><strong>{item.name}</strong><small>{item.audience}</small></button>)}</section>

        <section className={styles.viewOptions}><header><span>CHOOSE ONE OF FOUR APPROVED VIEWS</span><strong>{template.name}</strong></header><div>{template.views.map((item, index) => <button key={item.id} className={proposalView.id === item.id ? styles.selectedView : ""} onClick={() => setProposalView(item)}><i>{index + 1}</i><span><b>{item.name}</b><small>{item.description}</small></span></button>)}</div></section>

        <section className={styles.builder}>
          <aside className={styles.pageOrder}><header><span>PROPOSAL ORDER</span><h2>{template.shortName}</h2><p>{pageOrder.length} pages selected</p></header><div>{pageOrder.map((page, index) => <button key={`${page}-${index}`} className={activePage === page ? styles.activePage : ""} onClick={() => setActivePage(page)}><i>{index + 1}</i><span>{page}</span>{assessmentProposalPages.includes(page as typeof assessmentProposalPages[number]) && <b>ASSESSMENT</b>}</button>)}</div><footer><strong>Core pages are locked</strong><span>Assessment pages are selected per Deal.</span></footer></aside>

          <section className={styles.preview}>
            <header><div><span>YELLO ENERGY GROUP · {activePage.toUpperCase()}</span><h2>{activePage}</h2><p>{template.name} · {proposalView.name}</p></div><b>{template.detail}</b></header>
            {activePage === "Cover" ? <div className={styles.cover}><span>PREPARED FOR</span><h3>Client name</h3><p>Project address</p><div><strong>A clearer energy path.</strong><small>Prepared by Yello Energy Group</small></div></div> : assessmentProposalPages.includes(activePage as typeof assessmentProposalPages[number]) ? <div className={styles.assessmentPreview}><span>APPROVED ASSESSMENT IMAGE</span><h3>{activePage}</h3><div className={styles.chart}><i /><i /><i /><i /></div><p>The generated assessment image for this Deal will appear here. It remains a single controlled page for the rep and proposal.</p></div> : <div className={styles.contentPreview}><span>CONTROLLED TEMPLATE PAGE</span><h3>{activePage}</h3><p>{template.description}</p><div><article><b>Verified deal data</b><small>Client, site, product and approved pricing populate automatically.</small></article><article><b>Rep-reviewed wording</b><small>The rep confirms the client context before sending.</small></article></div></div>}
            <footer><span>Proposal draft · preview only</span><b>Page {Math.max(1, pageOrder.indexOf(activePage) + 1)} of {pageOrder.length}</b></footer>
          </section>

          <aside className={styles.controls}><header><span>ASSESSMENT PAGES</span><h2>Choose what helps this client.</h2><p>Every approved report image is available. Defaults change with the template.</p></header><div>{assessmentProposalPages.map((page) => <label key={page} className={assessmentPages.includes(page) ? styles.included : ""}><input type="checkbox" checked={assessmentPages.includes(page)} onChange={() => toggleAssessmentPage(page)} /><span>{page}</span><b>{assessmentPages.includes(page) ? "INCLUDED" : "OPTIONAL"}</b></label>)}</div><section><strong>Template disclaimer</strong><p>{template.disclaimer}</p></section>{template.id === "default" && <Link href="/proposal-templates/default-proposal">Open Complete Proposal →</Link>}<Link href="/deals">Use in Proposal Generation →</Link></aside>
        </section>
      </div>
    </section>
  </main>;
}
