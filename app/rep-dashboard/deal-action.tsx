"use client";
import { useState } from "react";

import { writeDealWork, type DealDashboardDraft } from "@/lib/deal-reminders";

export function DealAction({draft, token, mode}: {draft: DealDashboardDraft; token:string; mode:string}) {
  const [note, setNote] = useState(draft.note);
  const [action, setAction] = useState(draft.action);
  const [date, setDate] = useState(draft.dates?.[mode] ?? "");
  const [review, setReview] = useState(false);
  const [error, setError] = useState("");
  const scheduled = mode === "calendar" || mode === "reminders";
  const params = new URLSearchParams({rep:draft.rep,dealId:draft.dealId});
  if (draft.management) params.set("view","management");
  const back = "/deals?" + params;
  function backToDeal() {
    try {
      sessionStorage.setItem("deal-dashboard:" + token, JSON.stringify({
        ...draft, note, action, dates: {...draft.dates, [mode]: date},
      }));
    } catch { setError("Your draft could not be kept. Please try again."); return; }
    location.replace(back + "&draft=" + encodeURIComponent(token));
  }
  function save(event: React.FormEvent) {
    event.preventDefault();
    const at = new Date(date);
    if (scheduled && (!action.trim() || !Number.isFinite(at.getTime()) || at.getTime() <= Date.now())) {
      setError("Enter an action and a future date and time."); return;
    }
    if (!scheduled && !note.trim()) { setError("Enter a note first."); return; }
    if (!review) { setError(""); setReview(true); return; }
    const text = [note.trim(), draft.type === "Timeframe" && draft.timeframeReason && "Reason: " + draft.timeframeReason,
      draft.type === "Timeframe" && draft.decisionDate && "Expected decision: " + draft.decisionDate].filter(Boolean).join(" ");
    try {
      writeDealWork({id:token, rep:draft.rep, dealId:draft.dealId, client:draft.client, created:new Date().toISOString(),
        type:draft.type, actor:draft.management ? "Management" : draft.rep, note:text, action:action.trim(), ...(scheduled ? {[mode === "calendar" ? "calendar" : "reminder"]:at.toISOString()} : {})});
    } catch { setError("Unable to save. Your entry is still here."); return; }
    sessionStorage.removeItem("deal-dashboard:" + token);
    if (mode === "calendar") {
      const stamp = (time: Date) => time.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
      const title = (draft.client + " - " + action).replace(/\\/g, "\\\\").replace(/[\r\n]+/g, "\\n").replace(/[,;]/g, char => "\\" + char);
      const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Yello Energy Group//Sales CRM//EN", "BEGIN:VEVENT",
        "UID:" + crypto.randomUUID() + "@yeg.net.au", "DTSTAMP:" + stamp(new Date()), "DTSTART:" + stamp(at),
        "SUMMARY:" + title, "END:VEVENT", "END:VCALENDAR", ""];
      const url = URL.createObjectURL(new Blob([lines.join("\r\n")], {type:"text/calendar;charset=utf-8"}));
      const link = document.createElement("a");
      link.href = url;
      link.download = draft.dealId + ".ics";
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    location.replace(back + "&savedActivity=" + encodeURIComponent(token));
  }
  return <section><h3>{mode === "calendar" ? "Add to Calendar" : scheduled ? "Set Reminder" : "Deal Notes"} · {draft.client}</h3>
    <form onSubmit={save} style={{display:"grid",gap:10}}>
      <label>Note <textarea readOnly={review} value={note} onChange={e=>setNote(e.target.value)} required={!scheduled} /></label>
      <label>Next action <input readOnly={review} value={action} onChange={e=>setAction(e.target.value)} required={scheduled} /></label>
      {scheduled && <label>Date and time (local) <input type="datetime-local" readOnly={review} required value={date} onChange={e=>setDate(e.target.value)} /></label>}
      <div><button type="submit">{review ? "Confirm and return to deal" : "Review entry"}</button> {review ? <button type="button" onClick={() => setReview(false)}>Back to edit</button> : <button type="button" onClick={backToDeal}>Back to {draft.client}’s deal</button>}</div>
      {error && <p role="alert">{error}</p>}
    </form></section>;
}
