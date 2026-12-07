"use client";
import { useActionState, useState } from "react";
import { saveWork } from "../lib/save-work";
const choices = {
  lead: ["New Lead", "Working On It", "Qualified", "Nurture", "Rejected"],
  deal: [
    "New Deal",
    "Project Assessment",
    "Prepare Proposal",
    "Proposal Sent",
    "Follow Up",
    "Negotiation",
    "Timeframe",
    "No Response",
    "Sale Lost",
  ],
  contact: ["Call", "Email", "SMS", "Meeting", "Note"],
};
export function WorkForm({
  id,
  event,
  mode,
  screen,
  expected = "",
  current = "",
  previous = "",
}: {
  id: string;
  event: string;
  mode: keyof typeof choices;
  screen: "deal" | "lead";
  expected?: string;
  current?: string;
  previous?: string;
}) {
  const [error, action, pending] = useActionState(saveWork, "");
  const [selection, setSelection] = useState(current || choices[mode][0]);
  const [detail, setDetail] = useState(previous);
  return (
    <form action={action} className="allocation-form">
      <input type="hidden" name="lead" value={id} />
      <input type="hidden" name="event" value={event} />
      <input type="hidden" name="action" value={mode} />
      <input type="hidden" name="screen" value={screen} />
      <input type="hidden" name="expected" value={expected} />
      <input type="hidden" name="previous" value={previous} />
      <label>
        {mode === "deal"
          ? "Deal stage"
          : mode === "lead"
            ? "Lead status"
            : "Contact method"}
        <select
          name="kind"
          value={selection}
          onChange={(e) => setSelection(e.target.value)}
        >
          {choices[mode].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </label>
      <label>
        {mode === "contact" ? "Conversation note" : "Next action"}
        <textarea
          name="detail"
          required
          maxLength={1000}
          value={detail}
          onChange={(e) => setDetail(e.target.value)}
        />
      </label>
      <button className="button primary" disabled={pending}>
        {mode === "contact"
          ? "Log communication"
          : mode === "lead"
            ? "Save lead"
            : "Save deal"}
      </button>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
