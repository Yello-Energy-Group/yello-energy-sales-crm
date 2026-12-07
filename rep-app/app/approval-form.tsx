"use client";

import { useActionState, useState } from "react";
import { saveApproval } from "../lib/approval-actions";

export function ApprovalForm({
  id,
  mode,
  selling,
}: {
  id: string;
  mode: "request-access" | "confirm-access" | "request-price" | "decide-price";
  selling?: number;
}) {
  const [stableId] = useState(id),
    [message, action, pending] = useActionState(saveApproval, "");
  const [details, setDetails] = useState(""),
    [section, setSection] = useState(""),
    [amount, setAmount] = useState("");
  const [choice, setChoice] = useState(
    mode === "request-access" ? "View Only" : "Price Match",
  );
  return (
    <form action={action} className="allocation-form">
      <input type="hidden" name="id" value={stableId} />
      {mode === "request-access" && (
        <>
          <label>
            Sales board or section
            <input
              required
              maxLength={120}
              name="section"
              value={section}
              onChange={(e) => setSection(e.target.value)}
            />
          </label>
          <label>
            Access required
            <select
              name="level"
              value={choice}
              onChange={(e) => setChoice(e.target.value)}
            >
              {["View Only", "Work", "Approve / Manage"].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label>
            Business reason
            <textarea
              required
              maxLength={1000}
              name="reason"
              value={details}
              onChange={(e) => setDetails(e.target.value)}
            />
          </label>
        </>
      )}
      {mode === "request-price" && (
        <>
          <label>
            Customer requested price (AUD)
            <input
              required
              name="amount"
              type="number"
              min=".01"
              max={selling ? (selling - 1) / 100 : undefined}
              step=".01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </label>
          <label>
            Reason
            <select
              name="reason"
              value={choice}
              onChange={(e) => setChoice(e.target.value)}
            >
              {[
                "Price Match",
                "Referral Chain",
                "Friends",
                "Repeat Client",
                "Other",
              ].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
        </>
      )}
      {(mode === "request-price" || mode === "decide-price") && (
        <label>
          {mode === "decide-price"
            ? "Management decision note"
            : "Supporting evidence or reference"}
          <textarea
            required
            maxLength={1500}
            name="details"
            value={details}
            onChange={(e) => setDetails(e.target.value)}
          />
        </label>
      )}
      {message && (
        <p className="notice" role="alert">
          {message}
        </p>
      )}
      {mode === "decide-price" ? (
        <div>
          <button
            disabled={pending}
            className="button primary"
            name="action"
            value="Approved"
          >
            Approve requested price
          </button>{" "}
          <button
            disabled={pending}
            className="button"
            name="action"
            value="Returned to Rep"
          >
            Return to rep
          </button>
        </div>
      ) : (
        <button
          disabled={pending}
          className="button primary"
          name="action"
          value={mode}
        >
          {
            {
              "request-access": "Send to management",
              "confirm-access": "Confirm business need",
              "request-price": "Submit price request",
            }[mode]
          }
        </button>
      )}
    </form>
  );
}
