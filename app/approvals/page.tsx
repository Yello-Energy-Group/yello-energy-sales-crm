"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import "./approvals.css";

type ApprovalTab = "Price Approvals" | "Finance Applications" | "Submission Approvals";
type FinanceApprovalStatus = "Pending" | "Applied" | "Approved" | "Rejected";
type SubmissionApprovalStatus = "Pending Manual Review" | "Approved · Outstanding Items" | "Returned to Rep";

export default function ApprovalsPage() {
  const [activeTab, setActiveTab] = useState<ApprovalTab>("Finance Applications");
  const [financeStatus, setFinanceStatus] = useState<FinanceApprovalStatus>("Pending");
  const [approvalDate, setApprovalDate] = useState("");
  const [submissionApprovalStatus, setSubmissionApprovalStatus] = useState<SubmissionApprovalStatus>("Pending Manual Review");
  const isOpen = financeStatus === "Pending" || financeStatus === "Applied";

  function updateFinanceStatus(nextStatus: FinanceApprovalStatus) {
    if (!isOpen) return;
    setFinanceStatus(nextStatus);
    setApprovalDate(nextStatus === "Approved" ? "18 Oct 2026" : "");
  }

  return (
    <main className="ap-app">
      <aside className="ap-sidebar">
        <div className="ap-logo"><Image src="/yello-energy-group-logo.jpg" alt="Yello Energy Group" width={529} height={139} priority /></div>
        <nav aria-label="CRM navigation"><Link href="/lead-management">⌂ <span>Home</span></Link><Link href="/client-profile">◆ <span>Client Profile</span></Link><Link href="/">◎ <span>Pricing</span></Link><Link href="/rep-tools">↗ <span>Rep Tools</span></Link><a className="active">✓ <span>Approvals</span></a></nav>
      </aside>
      <section className="ap-workspace">
        <header><div><span>APPROVALS</span><strong>Keep Every Client Decision Moving.</strong></div><b>JR</b></header>
        <div className="ap-content">
          <section className="ap-hero"><div><span>YOUR APPROVAL WORK</span><h1>Know What Needs Your Attention.</h1><p>Work with the client, update only the permitted status and keep every decision dated.</p></div><strong>{isOpen ? "1 OPEN" : "0 OPEN"}</strong></section>
          <nav className="ap-tabs" aria-label="Approval types">{(["Price Approvals", "Finance Applications", "Submission Approvals"] as ApprovalTab[]).map((tab) => <button key={tab} className={activeTab === tab ? "active" : ""} onClick={() => setActiveTab(tab)}>{tab}{tab !== "Price Approvals" && <b>1</b>}</button>)}</nav>
          {activeTab === "Price Approvals" ? <section className="ap-empty"><h2>Price Approvals</h2><p>The existing price-approval workflow will remain here. No pricing rule has been changed in this review.</p></section> : activeTab === "Submission Approvals" ? <section className="ap-submission-approval">
            <header><div><span>APPROVAL SUBMISSION</span><h2>Aarav Sharma</h2><p>Management may approve the sale while keeping every missing item assigned to the rep.</p></div><em>{submissionApprovalStatus}</em></header>
            <div className="ap-record"><article><span>Client ID</span><strong>CID-001245</strong></article><article><span>Sale / Deal</span><strong>YEL-001245</strong></article><article><span>Assigned Rep</span><strong>Jack</strong></article><article><span>Submitted</span><strong>18 Oct 2026</strong></article><article><span>Submission Type</span><strong>Approval Submission</strong></article><article><span>Open Items</span><strong>3 documents · 2 checks</strong></article></div>
            <div className="ap-missing-grid"><section><span>MISSING SALES DOCUMENTS</span><h3>Rep Follow-Up Required</h3><ul><li>PV Design</li><li>Site Legend</li><li>Signed Contract</li></ul></section><section><span>UNCHECKED SUBMISSION ITEMS</span><h3>Manual Review Required</h3><ul><li>Site Visit evidence and notes</li><li>Product quantities match the contract</li></ul></section></div>
            <aside className="ap-exception-note"><b>APPROVAL DOES NOT CLOSE THE MISSING ITEMS</b><span>Approving this sale allows management to proceed. The open documents and checks remain visible on the rep's dashboard and in this approval record until supplied and verified.</span></aside>
            <div className="ap-approval-actions"><button type="button" className="return" disabled={submissionApprovalStatus !== "Pending Manual Review"} onClick={() => setSubmissionApprovalStatus("Returned to Rep")}>Return to Rep</button><button type="button" className="approve" disabled={submissionApprovalStatus !== "Pending Manual Review"} onClick={() => setSubmissionApprovalStatus("Approved · Outstanding Items")}>Approve Sale With Outstanding Items</button></div>
          </section> : <section className="ap-finance">
            <header><div><span>FINANCE APPLICATION</span><h2>Aarav Sharma</h2><p>Only Finance Status is editable while this application remains open.</p></div><em className={financeStatus.toLowerCase()}>{financeStatus}</em></header>
            <div className="ap-record">
              <article><span>Client ID</span><strong>CID-001245</strong></article>
              <article><span>Finance Provider</span><strong>Plenti</strong></article>
              <article><span>Application No</span><strong>PL-APP-1048</strong></article>
              <article><span>Application Date</span><strong>18 Oct 2026</strong></article>
              <article><span>Approval Date</span><strong>{approvalDate || "Not Approved"}</strong></article>
              <article><span>Assigned Rep</span><strong>Jack</strong></article>
            </div>
            <div className="ap-status-control"><div><span>FINANCE STATUS</span><h3>{isOpen ? "Update the Client's Finance Progress." : "This Finance Outcome Is Locked."}</h3><p>{isOpen ? "This is the only field the rep can change in this approval record." : "An Admin request is required to correct a final finance outcome."}</p></div><select value={financeStatus} disabled={!isOpen} onChange={(event) => updateFinanceStatus(event.target.value as FinanceApprovalStatus)} aria-label="Finance Status"><option>Pending</option><option>Applied</option><option>Approved</option><option>Rejected</option></select></div>
            {(financeStatus === "Pending" || financeStatus === "Applied") && <aside className="ap-task"><b>REP TASK REQUIRED</b><span>This open application will raise a task under the assigned rep when task automation is built.</span><em>Future automation</em></aside>}
            {financeStatus === "Approved" && <aside className="ap-approved"><b>APPROVED · {approvalDate}</b><span>The approval date was added automatically when the status changed to Approved.</span></aside>}
          </section>}
        </div>
      </section>
    </main>
  );
}
