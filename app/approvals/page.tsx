"use client";

import { crmDateFormatter } from "@/lib/crm-date.mjs";
import { CrmScrollArea } from "@/components/crm-scroll-area";
import Image from "next/image";
import { useEffect, useState } from "react";
import Link from "@/components/review-link";
import { CrmSidebarNav } from "@/components/crm-sidebar-nav";
import { RegisterPeriodSelects } from "@/components/register-period-selects";
import { clientProfileStorageKey, readSavedProfiles, recordClientProfile, type FoundationProfile } from "@/lib/client-foundation";
import { fitsRegisterPeriod } from "@/lib/register-period";
import { useReviewAdmission } from "@/lib/hosting/browser-admission";
import { PriceApprovals } from "./price-approvals";
import "./approvals.css";

const tabs = ["Approval Overview", "Price Approvals", "Product Changes", "Finance Applications", "Submission Approvals"] as const;
const emptyFilters = { month: "", year: "", query: "" };
const dateLabel = crmDateFormatter({ dateStyle: "medium", timeZone: "Australia/Sydney" });

type SubmissionProfile = FoundationProfile & {
  preferredName?: string;
  submission?: { at: string; path: "approved" | "management"; awaitingFinance?:boolean; repName?: string };
  submissionDecision?: { requestAt: string; at: string; status: DecisionStatus; note: string };
};
type DecisionStatus = "Approved · Outstanding Items" | "Returned to Rep";
type DecisionDraft = { profile: SubmissionProfile; at: string; status: DecisionStatus; note: string; step: 1 | 2 };

export default function ApprovalsPage() {
  const [tab, setTab] = useState<typeof tabs[number]>("Approval Overview");
  const [profiles, setProfiles] = useState<SubmissionProfile[]>([]);
  const [draft, setDraft] = useState(emptyFilters);
  const [filters, setFilters] = useState(emptyFilters);
  const [review, setReview] = useState<DecisionDraft>();
  const [error, setError] = useState("");
  const { open: admitSelection } = useReviewAdmission();

  useEffect(() => {
    const refresh = () => setProfiles(readSavedProfiles<SubmissionProfile>());
    const onStorage = (event: StorageEvent) => { if (!event.key || event.key === clientProfileStorageKey) refresh(); };
    refresh();
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const submissions = profiles.flatMap(profile => profile.submission?.path === "management" && Number.isFinite(Date.parse(profile.submission.at))
    ? [{ profile, request: profile.submission }] : []);
  const query = filters.query.trim().toLowerCase();
  const rows = tab === "Approval Overview" || tab === "Submission Approvals"
    ? submissions.filter(({ profile, request }) => fitsRegisterPeriod(request.at, filters.month, filters.year) &&
      (!query || [profile.clientId, profile.preferredName, profile.leadId, request.repName].some(value => value?.toLowerCase().includes(query))))
    : [];

  function confirmDecision() {
    if (!review || review.step !== 2 || !review.note.trim()) return;
    const { profile, at, status, note } = review;
    const decision = { requestAt: at, at: new Date().toISOString(), status, note: note.trim() };
    try {
      setProfiles(recordClientProfile({ ...profile, submissionDecision: decision }, profile, "Management", [
        { label: "Submission Approval Status", current: "Pending Management Review", proposed: status },
        { label: "Decision Note", current: "", proposed: decision.note },
      ]));
      setReview(undefined);
    } catch {
      setError("This request changed before the decision was saved. Reopen the request and review it again.");
      setProfiles(readSavedProfiles<SubmissionProfile>());
    }
  }

  return <main className="ap-app">
    <aside className="ap-sidebar">
      <div className="ap-logo"><Image src="/yello-energy-group-logo.jpg" alt="Yello Energy Group" width={529} height={139} priority /></div>
      <CrmSidebarNav active="approvals" view="management" />
    </aside>
    <section className="ap-workspace">
      <header><div><span>MANAGEMENT APPROVALS</span><strong>Approvals</strong></div></header>
      <div className="ap-content">
        <section data-crm-hero className="crm-workspace-hero ap-hero"><div><h1>Approvals</h1><p>Review requests and their supporting records.</p></div></section>
        <nav className="ap-tabs" aria-label="Approval types">{tabs.map(option =>
          <button type="button" key={option} aria-pressed={tab === option} className={tab === option ? "active" : ""} onClick={() => setTab(option)}>{option}</button>
        )}</nav>
        {tab==="Price Approvals" ? <PriceApprovals/> : <section className="ap-overview">
          <header><div><h2>{tab}</h2></div><b>{rows.length} requests</b></header>
          <form className="crm-period-search" aria-label="Search approvals" onSubmit={event => { event.preventDefault(); setFilters(draft); }}>
            <label><span>Search</span><input type="search" value={draft.query} placeholder="Client Name, Client ID, Lead ID or Rep Name" onChange={event => setDraft({ ...draft, query: event.target.value })} /></label>
            <RegisterPeriodSelects month={draft.month} year={draft.year} onMonth={month => setDraft({ ...draft, month })} onYear={year => setDraft({ ...draft, year })} dates={submissions.map(({ request }) => request.at)} />
            <button type="submit">Submit</button><button type="button" onClick={() => { setDraft(emptyFilters); setFilters(emptyFilters); }}>Clear</button>
          </form>
          <CrmScrollArea className="ap-overview-table-wrap" aria-label="Approval requests">
            <table className="crm-front-register ap-overview-table">
              <thead><tr><th>Client Name</th><th>Client ID</th><th>Rep Name</th><th>Request Type</th><th>Date Raised</th><th>Status</th><th>Action</th></tr></thead>
              <tbody>{rows.map(({ profile, request }) => {
                const decision = profile.submissionDecision?.requestAt === request.at ? profile.submissionDecision : undefined;
                return <tr key={profile.clientId}>
                <td>{profile.leadId ? <Link className="crm-record-name" href={"/client-profile?" + new URLSearchParams({ leadId: profile.leadId })}>{profile.preferredName || profile.clientId}</Link> : (profile.preferredName || profile.clientId)}</td><td>{profile.clientId}</td><td>{request.repName || "—"}</td>
                <td>Sale Submission</td><td>{dateLabel.format(new Date(request.at))}</td><td>{decision?.status ?? (request.awaitingFinance ? "Awaiting Finance Approval" : "Pending Management Review")}</td>
                <td>
                  {!decision && <button type="button" onClick={() => void admitSelection(() => {
                    setError("");
                    setReview({ profile, at: request.at, status: "Returned to Rep", note: "", step: 1 });
                  })}>Review request</button>}
                </td>
              </tr>;
              })}{!rows.length && <tr><td colSpan={7}>No recorded requests match these filters.</td></tr>}</tbody>
            </table>
          </CrmScrollArea>
        </section>}
        {review && tab!=="Price Approvals" && <section className="ap-overview" aria-labelledby="submission-decision">
          <header><div><h2 id="submission-decision">{review.step === 1 ? "Review Submission Decision" : "Confirm Submission Decision"}</h2><p>{review.profile.preferredName || review.profile.clientId}</p></div></header>
          {review.step === 1 ? <div className="crm-period-search">
            <label><span>Decision</span><select value={review.status} onChange={event => setReview({ ...review, status: event.target.value as DecisionStatus })}>
              <option>Returned to Rep</option><option>Approved · Outstanding Items</option>
            </select></label>
            <label><span>Decision Note</span><input value={review.note} onChange={event => setReview({ ...review, note: event.target.value })} /></label>
            <button type="button" disabled={!review.note.trim()} onClick={() => setReview({ ...review, step: 2 })}>Review change</button>
            <button type="button" onClick={() => setReview(undefined)}>Cancel</button>
          </div> : <div className="crm-period-search">
            <p>Pending Management Review → <strong>{review.status}</strong></p><p>{review.note}</p>
            <p>Outstanding items remain open.</p>
            <button type="button" onClick={() => setReview({ ...review, step: 1 })}>Back</button>
            <button type="button" disabled={Boolean(error)} onClick={confirmDecision}>Confirm and record</button>
          </div>}
          {error && <p role="alert">{error}</p>}
        </section>}
      </div>
    </section>
  </main>;
}
