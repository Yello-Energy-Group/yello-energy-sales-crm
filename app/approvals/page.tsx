"use client";

import { SalesWorkspace } from "@/components/sales-workspace";
import Image from "next/image";
import { hostedReview } from "@/lib/hosting/profile";
import { SignedHandoff } from "@/components/signed-handoff";
import { CrmSidebarNav } from "@/components/crm-sidebar-nav";
import { useReviewAdmission } from "@/lib/hosting/browser-admission";
import { useEffect, useMemo, useState } from "react";
import "./approvals.css";

type ApprovalTab = "Approval Overview" | "Price Approvals" | "Product Changes" | "Finance Applications" | "Submission Approvals";
type FinanceApprovalStatus = "Pending" | "Applied" | "Approved" | "Rejected";
type SubmissionApprovalStatus = "Pending Manual Review" | "Approved · Outstanding Items" | "Returned to Rep";
type PriceApprovalStatus = "Pending Management Review" | "Approved" | "Returned to Rep";
type ProductChangeApprovalStatus = "Pending Management Review" | "Approved" | "Declined";
type ProductMessageChannel = "Call" | "Email" | "SMS";
type ClientActivityRecord = {
  id: string;
  createdAt: string;
  person: "Management";
  source: ProductMessageChannel;
  detail: string;
  templateName: string;
};

const clientId = "CID-001245";
const productChangeStatusKey = `yeg-product-change-approval:${clientId}`;
const clientActivityKey = `yeg-client-activity:${clientId}`;

const productChangeDetails = {
  currentProduct: "Pylontech · 20 kWh battery",
  changeRequired: "Approved equivalent · 20 kWh battery",
  reason: "Product availability for the scheduled installation",
  commitment: "The replacement will match the signed product specification or be a better approved product.",
};

function getProductChangeTemplate(status: ProductChangeApprovalStatus, channel: ProductMessageChannel) {
  const outcome = status === "Approved"
    ? "The product change has been approved."
    : status === "Declined"
      ? "The product change was not approved, so your original signed product remains unchanged."
      : "The product change is currently under management review.";
  const details = `Current product: ${productChangeDetails.currentProduct}. Change required: ${productChangeDetails.changeRequired}. Reason: ${productChangeDetails.reason}. ${productChangeDetails.commitment}`;
  const disclaimer = "Please respond within 48 hours if you do not accept this change. If we do not receive a response within 48 hours, the change will be treated as accepted.";
  if (channel === "SMS") return { name: `Product change · ${status}`, message: `Hi Aarav, ${outcome} ${details} ${disclaimer} Yello Energy Group.` };
  if (channel === "Call") return { name: `Product change call · ${status}`, message: `Spoke with Aarav about the proposed product change. ${outcome} ${details} Explained the 48-hour response period and recorded the client's questions or response below.` };
  return { name: `Product change · ${status}`, message: `Hi Aarav,\n\n${outcome}\n\n${details}\n\n${disclaimer}\n\nYello Energy Group` };
}

export default function ApprovalsPage() {
  return <SalesWorkspace page="decision"><PrototypeApprovals/></SalesWorkspace>;
}

function PrototypeApprovals() {
  const { open: admitRequest, cancel: cancelRequest } = useReviewAdmission();
  const [activeTab, setActiveTab] = useState<ApprovalTab>("Approval Overview");
  function openApproval(tab: ApprovalTab) {
    if (tab === "Approval Overview") {
      cancelRequest();
      setActiveTab(tab);
    } else void admitRequest(() => setActiveTab(tab));
  }
  const [priceApprovalStatus, setPriceApprovalStatus] = useState<PriceApprovalStatus>("Pending Management Review");
  const [priceDecisionNote, setPriceDecisionNote] = useState("");
  const [productChangeStatus, setProductChangeStatus] = useState<ProductChangeApprovalStatus>("Pending Management Review");
  const [productChangeDecisionNote, setProductChangeDecisionNote] = useState("");
  const [messageChannel, setMessageChannel] = useState<ProductMessageChannel>("Email");
  const [callConversation, setCallConversation] = useState("");
  const [clientActivity, setClientActivity] = useState<ClientActivityRecord[]>([]);
  const [financeStatus, setFinanceStatus] = useState<FinanceApprovalStatus>("Pending");
  const [approvalDate, setApprovalDate] = useState("");
  const [submissionApprovalStatus, setSubmissionApprovalStatus] = useState<SubmissionApprovalStatus>("Pending Manual Review");
  const isFinanceOpen = financeStatus === "Pending" || financeStatus === "Applied";
  const selectedTemplate = useMemo(() => getProductChangeTemplate(productChangeStatus, messageChannel), [messageChannel, productChangeStatus]);
  const openCount = Number(priceApprovalStatus === "Pending Management Review") + Number(productChangeStatus === "Pending Management Review") + Number(isFinanceOpen) + Number(!hostedReview && submissionApprovalStatus === "Pending Manual Review");
  const tabCounts: Record<ApprovalTab, number> = {
    "Approval Overview": openCount,
    "Price Approvals": Number(priceApprovalStatus === "Pending Management Review"),
    "Product Changes": Number(productChangeStatus === "Pending Management Review"),
    "Finance Applications": Number(isFinanceOpen),
    "Submission Approvals": Number(!hostedReview && submissionApprovalStatus === "Pending Manual Review"),
  };
  const approvalQueue = useMemo(() => [
    { id: "APR-PRICE-1048", type: "Price Approval", client: "Aarav Sharma", required: "$13,200 requested price requires management decision", raisedBy: "Jack", dateRaised: "28 Oct 2026", assignedTo: "Management", priority: "High", age: "8 days", lastUpdate: "28 Oct 2026 · Time not recorded", status: priceApprovalStatus, tab: "Price Approvals" as ApprovalTab },
    { id: "APR-PRODUCT-1052", type: "Product Change", client: "Aarav Sharma", required: "Review the proposed replacement against the signed product", raisedBy: "Management", dateRaised: "05 Nov 2026", assignedTo: "Management", priority: "High", age: "Today", lastUpdate: "05 Nov 2026 · Time not recorded", status: productChangeStatus, tab: "Product Changes" as ApprovalTab },
    { id: "APR-FINANCE-1037", type: "Finance Application", client: "Aarav Sharma", required: "Confirm the current Plenti application outcome", raisedBy: "Jack", dateRaised: "18 Oct 2026", assignedTo: "Jack", priority: "Normal", age: "18 days", lastUpdate: approvalDate ? `${approvalDate} · Time not recorded` : "18 Oct 2026 · Time not recorded", status: financeStatus, tab: "Finance Applications" as ApprovalTab },
    { id: "APR-SALE-1038", type: "Submission Approval", client: "Aarav Sharma", required: "Review missing documents and unchecked sale items", raisedBy: "Jack", dateRaised: "18 Oct 2026", assignedTo: "Management", priority: "High", age: "18 days", lastUpdate: "18 Oct 2026 · Time not recorded", status: submissionApprovalStatus, tab: "Submission Approvals" as ApprovalTab },
  ].filter(row => !hostedReview || row.tab !== "Submission Approvals"), [approvalDate, financeStatus, priceApprovalStatus, productChangeStatus, submissionApprovalStatus]);
  const completedApprovalCount = approvalQueue.filter((request) => request.status === "Approved" || request.status === "Approved · Outstanding Items").length;
  const returnedApprovalCount = approvalQueue.filter((request) => request.status === "Returned to Rep" || request.status === "Declined" || request.status === "Rejected").length;

  useEffect(() => {
    const storedStatus = window.localStorage.getItem(productChangeStatusKey);
    if (storedStatus === "Pending Management Review" || storedStatus === "Approved" || storedStatus === "Declined") setProductChangeStatus(storedStatus);
    try {
      const storedActivity = JSON.parse(window.localStorage.getItem(clientActivityKey) ?? "[]") as ClientActivityRecord[];
      if (Array.isArray(storedActivity)) setClientActivity(storedActivity.filter((entry) => entry?.id?.startsWith("product-change-")));
    } catch {
      setClientActivity([]);
    }
  }, []);

  function updateFinanceStatus(nextStatus: FinanceApprovalStatus) {
    if (!isFinanceOpen) return;
    setFinanceStatus(nextStatus);
    setApprovalDate(nextStatus === "Approved" ? new Intl.DateTimeFormat("en-AU", { day: "2-digit", month: "short", year: "numeric" }).format(new Date()) : "");
  }

  function decidePrice(nextStatus: Exclude<PriceApprovalStatus, "Pending Management Review">) {
    if (priceApprovalStatus !== "Pending Management Review" || !priceDecisionNote.trim()) return;
    setPriceApprovalStatus(nextStatus);
  }

  function decideProductChange(nextStatus: Exclude<ProductChangeApprovalStatus, "Pending Management Review">) {
    if (productChangeStatus !== "Pending Management Review" || !productChangeDecisionNote.trim()) return;
    setProductChangeStatus(nextStatus);
    window.localStorage.setItem(productChangeStatusKey, nextStatus);
  }

  function sendProductChangeMessage() {
    const sentMessage = messageChannel === "Call" ? callConversation.trim() : selectedTemplate.message;
    if (!sentMessage) return;
    const entry: ClientActivityRecord = {
      id: `product-change-${Date.now()}`,
      createdAt: new Date().toISOString(),
      person: "Management",
      source: messageChannel,
      detail: `${selectedTemplate.name}: ${sentMessage}`,
      templateName: selectedTemplate.name,
    };
    let allActivity: unknown[] = [];
    try {
      const stored = JSON.parse(window.localStorage.getItem(clientActivityKey) ?? "[]");
      if (Array.isArray(stored)) allActivity = stored;
    } catch {
      allActivity = [];
    }
    const nextActivity = [entry, ...allActivity];
    window.localStorage.setItem(clientActivityKey, JSON.stringify(nextActivity));
    setClientActivity((current) => [entry, ...current]);
    if (messageChannel === "Call") setCallConversation("");
  }

  return (
    <main className="ap-app">
      <aside className="ap-sidebar">
        <div className="ap-logo"><Image src="/yello-energy-group-logo.jpg" alt="Yello Energy Group" width={529} height={139} priority /></div>
        <CrmSidebarNav active="approvals" view="management" />
      </aside>
      <section className="ap-workspace">
        <header><div><span>MANAGEMENT APPROVALS</span><strong>Keep Every Client Decision Moving.</strong></div><b>VK</b></header>
        <div className="ap-content">
          <section className="ap-hero"><div><span>APPROVAL CONTROL</span><h1>Know What Needs Your Attention.</h1><p>Review the evidence, record the decision and keep the original request unchanged.</p></div><strong>{openCount} OPEN</strong></section>
          <nav className="ap-tabs" aria-label="Approval types">{(["Approval Overview", "Price Approvals", "Product Changes", "Finance Applications", "Submission Approvals"] as ApprovalTab[]).map((tab) => <button key={tab} className={activeTab === tab ? "active" : ""} onClick={() => openApproval(tab)}>{tab}{tabCounts[tab] > 0 && <b>{tabCounts[tab]}</b>}</button>)}</nav>
          {activeTab === "Approval Overview" ? <section className="ap-overview">
            <header><div><span>ALL APPROVAL REQUESTS</span><h2>Approval Overview</h2><p>See the complete queue first, then open the working record that needs attention.</p></div><b>{openCount} Open Requests</b></header>
            <div className="ap-overview-totals"><article><span>Total Requests</span><strong>{approvalQueue.length}</strong><small>All approval types</small></article><article className="pending"><span>Open</span><strong>{openCount}</strong><small>Action still required</small></article><article className="approved"><span>Approved</span><strong>{completedApprovalCount}</strong><small>Decision completed</small></article><article className="returned"><span>Returned / Declined</span><strong>{returnedApprovalCount}</strong><small>Rep action or closed</small></article></div>
            <div className="ap-overview-table-wrap"><table className="ap-overview-table"><thead><tr><th>Status</th><th>Type of Task</th><th>Client</th><th>What Is Required</th><th>Raised By</th><th>Date Raised</th><th>Assigned To</th><th>Priority</th><th>Age</th><th>Last Update</th><th>Action</th></tr></thead><tbody>{approvalQueue.map((request) => <tr key={request.id} tabIndex={0} onClick={() => openApproval(request.tab)} onKeyDown={(event) => { if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) {
  event.preventDefault();
  openApproval(request.tab);
} }}><td><span className={`ap-status ${request.status.toLowerCase().replaceAll(" ", "-").replaceAll("·", "")}`}>{request.status}</span></td><td><strong>{request.type}</strong><small>{request.id}</small></td><td>{request.client}</td><td>{request.required}</td><td>{request.raisedBy}</td><td>{request.dateRaised}</td><td>{request.assignedTo}</td><td><em className={request.priority === "High" ? "high" : ""}>{request.priority}</em></td><td>{request.age}</td><td>{request.lastUpdate}</td><td><button type="button" onClick={(event) => { event.stopPropagation(); openApproval(request.tab); }}>Open Request →</button></td></tr>)}</tbody></table></div>
            <footer><b>HOW THIS PAGE WORKS</b><span>This is the management tally. Product Change, Finance Application, Submission and Price Approval remain the working areas where pending tasks are reviewed and completed.</span></footer>
          </section> : activeTab === "Price Approvals" ? <section className="ap-price-approval">
            <header><div><span>LOWER PRICE REQUEST</span><h2>Aarav Sharma</h2><p>The rep cannot promise the requested price until management records a decision.</p></div><em className={priceApprovalStatus === "Approved" ? "approved" : priceApprovalStatus === "Returned to Rep" ? "returned" : ""}>{priceApprovalStatus}</em></header>
            <div className="ap-record"><article><span>Client ID</span><strong>CID-001245</strong></article><article><span>Deal ID</span><strong>DEAL-001245</strong></article><article><span>Assigned Rep</span><strong>Jack</strong></article><article><span>System</span><strong>10.35 kW PV</strong></article><article><span>Submitted</span><strong>28 Oct 2026</strong></article><article><span>Request Status</span><strong>{priceApprovalStatus}</strong></article></div>
            <div className="ap-price-grid"><article><span>REP-APPROVED PRICE</span><strong>$13,900</strong><small>The approved selling price available to the rep.</small></article><article className="requested"><span>CUSTOMER REQUESTED PRICE</span><strong>$13,200</strong><small>$700 below the rep-approved price.</small></article><article><span>REQUEST REASON</span><strong>Competitor quote</strong><small>Competitor quotation attached to the request.</small></article></div>
            <aside className="ap-protection-note"><b>GP PROTECTION REVIEW</b><span>The protected server-side check and supporting evidence must be reviewed before approval. Direct Cost, GP and Minimum GP remain management-only and are never shown to the rep.</span></aside>
            <label className="ap-decision-note"><span>DECISION NOTE</span><textarea value={priceDecisionNote} disabled={priceApprovalStatus !== "Pending Management Review"} onChange={(event) => setPriceDecisionNote(event.target.value)} placeholder="Record why this request is approved or returned" /><small>The note becomes part of the permanent approval history.</small></label>
            <div className="ap-approval-actions"><button type="button" className="return" disabled={priceApprovalStatus !== "Pending Management Review" || !priceDecisionNote.trim()} onClick={() => decidePrice("Returned to Rep")}>Return to Rep</button><button type="button" className="approve" disabled={priceApprovalStatus !== "Pending Management Review" || !priceDecisionNote.trim()} onClick={() => decidePrice("Approved")}>Approve Requested Price</button></div>
            {priceApprovalStatus !== "Pending Management Review" && <aside className={priceApprovalStatus === "Approved" ? "ap-approved" : "ap-returned"}><b>{priceApprovalStatus.toUpperCase()}</b><span>{priceDecisionNote}</span><em>Decision locked · correction requires Admin</em></aside>}
          </section> : activeTab === "Product Changes" ? <section className="ap-product-change">
            <header><div><span>PRODUCT CHANGE APPROVAL</span><h2>Aarav Sharma</h2><p>The signed product remains unchanged until management records the decision.</p></div><em className={productChangeStatus === "Approved" ? "approved" : productChangeStatus === "Declined" ? "declined" : ""}>{productChangeStatus}</em></header>
            <div className="ap-record"><article><span>Client ID</span><strong>{clientId}</strong></article><article><span>Contract</span><strong>YEL-001245</strong></article><article><span>Assigned Rep</span><strong>Jack</strong></article><article><span>Requested By</span><strong>Management</strong></article><article><span>Submitted</span><strong>05 Nov 2026</strong></article><article><span>Approval Status</span><strong>{productChangeStatus}</strong></article></div>
            <div className="ap-product-change-grid">
              <article><span>CURRENT SIGNED PRODUCT</span><strong>{productChangeDetails.currentProduct}</strong><small>Protected until this request is approved.</small></article>
              <article><span>CHANGE REQUIRED</span><strong>{productChangeDetails.changeRequired}</strong><small>{productChangeDetails.commitment}</small></article>
              <article><span>REASON FOR CHANGE</span><strong>{productChangeDetails.reason}</strong><small>The client notice must state this reason clearly.</small></article>
            </div>
            <label className="ap-decision-note"><span>MANAGEMENT DECISION NOTE</span><textarea value={productChangeDecisionNote} disabled={productChangeStatus !== "Pending Management Review"} onChange={(event) => setProductChangeDecisionNote(event.target.value)} placeholder="Record the evidence and reason for this decision" /><small>The decision is permanent and becomes part of the approval history.</small></label>
            <div className="ap-approval-actions"><button type="button" className="return" disabled={productChangeStatus !== "Pending Management Review" || !productChangeDecisionNote.trim()} onClick={() => decideProductChange("Declined")}>Decline Change</button><button type="button" className="approve" disabled={productChangeStatus !== "Pending Management Review" || !productChangeDecisionNote.trim()} onClick={() => decideProductChange("Approved")}>Approve Product Change</button></div>
            <section className="ap-client-communication">
              <header><div><span>CLIENT COMMUNICATION</span><h3>Advise the Client and Record It.</h3><p>Email and SMS use the controlled notice. Call allows the rep to record the actual conversation.</p></div><b>Assigned to Jack</b></header>
              <div className="ap-channel-tabs" role="group" aria-label="How was the product change advised"><span>HOW WAS THE CHANGE ADVISED?</span><div>{(["Call", "SMS", "Email"] as ProductMessageChannel[]).map((channel) => <button type="button" key={channel} className={messageChannel === channel ? "active" : ""} onClick={() => setMessageChannel(channel)}>{channel}</button>)}</div></div>
              <div className="ap-message-facts"><article><span>Current Product</span><strong>{productChangeDetails.currentProduct}</strong></article><article><span>Change Required</span><strong>{productChangeDetails.changeRequired}</strong></article><article><span>Reason</span><strong>{productChangeDetails.reason}</strong></article><article><span>Product Commitment</span><strong>Matching or better approved product</strong></article></div>
              <label className="ap-message-preview"><span>{messageChannel === "Call" ? "CALL CONVERSATION NOTE" : `${messageChannel.toUpperCase()} TEMPLATE`}</span><textarea value={messageChannel === "Call" ? callConversation : selectedTemplate.message} readOnly={messageChannel !== "Call"} onChange={(event) => setCallConversation(event.target.value)} placeholder={messageChannel === "Call" ? selectedTemplate.message : undefined} /><small>{messageChannel === "Call" ? "Record what was explained, the client's response and any commitment made." : "Controlled template includes the 48-hour response notice and matching-or-better product commitment."}</small></label>
              <div className="ap-send-row"><p><b>48-HOUR NOTICE · LEGAL WORDING TO BE APPROVED</b>The client is asked to respond within 48 hours if they do not accept the change. The draft template states that no response will be treated as acceptance; production use remains blocked until the final disclaimer is approved.</p><button type="button" disabled={messageChannel === "Call" && !callConversation.trim()} onClick={sendProductChangeMessage}>{messageChannel === "Call" ? "Record Call" : `Send ${messageChannel}`}</button></div>
            </section>
            <section className="ap-communication-log"><header><span>CLIENT ACTIVITY · NEWEST TO OLDEST</span><h3>Product Change Communication</h3></header>{clientActivity.length ? <div>{clientActivity.map((entry) => <article key={entry.id}><time>{new Intl.DateTimeFormat("en-AU", { dateStyle: "medium", timeStyle: "short" }).format(new Date(entry.createdAt))}</time><strong>{entry.person} · {entry.source}</strong><b>{entry.templateName}</b><p>{entry.detail.replace(`${entry.templateName}: `, "")}</p></article>)}</div> : <p>No client communication recorded for this product change.</p>}</section>
          </section> : activeTab === "Submission Approvals" ? hostedReview ? <SignedHandoff management /> : <section className="ap-submission-approval">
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
            <div className="ap-status-control"><div><span>FINANCE STATUS</span><h3>{isFinanceOpen ? "Update the Client's Finance Progress." : "This Finance Outcome Is Locked."}</h3><p>{isFinanceOpen ? "This is the only field the rep can change in this approval record." : "An Admin request is required to correct a final finance outcome."}</p></div><select value={financeStatus} disabled={!isFinanceOpen} onChange={(event) => updateFinanceStatus(event.target.value as FinanceApprovalStatus)} aria-label="Finance Status"><option>Pending</option><option>Applied</option><option>Approved</option><option>Rejected</option></select></div>
            {(financeStatus === "Pending" || financeStatus === "Applied") && <aside className="ap-task"><b>REP TASK REQUIRED</b><span>This open application will raise a task under the assigned rep when task automation is built.</span><em>Future automation</em></aside>}
            {financeStatus === "Approved" && <aside className="ap-approved"><b>APPROVED · {approvalDate}</b><span>The approval date was added automatically when the status changed to Approved.</span></aside>}
          </section>}
        </div>
      </section>
    </main>
  );
}
