"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import type { Lead } from "../../lib/supabase";

type Feedback = { message: string; field?: string };

const submitFailure = "The assignment could not be confirmed. Review the queue before trying again.";

export function AllocationForm({ lead, reps }: {
  lead: Pick<Lead, "lead_id" | "lead_status">;
  reps: { user_id: string; display_name: string }[];
}) {
  const [error, setError] = useState<Feedback>();
  const [choices, setChoices] = useState(reps);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const body = new URLSearchParams();
    for (const [key, value] of new FormData(form)) {
      if (typeof value === "string") body.append(key, value);
    }
    setPending(true);
    setError(undefined);
    try {
      const response = await fetch(form.action, { method: "POST", headers: { Accept: "application/json" }, body });
      const data = await response.json();
      if (response.status === 422 && typeof data.message === "string") {
        if (Array.isArray(data.reps)) {
          setChoices(data.reps);
          const selection = form.elements.namedItem("rep_id");
          if (selection instanceof HTMLSelectElement) selection.value = "";
        }
        setError({ message: data.message, field: data.field });
      } else if (response.ok && typeof data.location === "string") {
        window.location.assign(data.location);
      } else {
        setError({ message: submitFailure });
      }
    } catch {
      setError({ message: submitFailure });
    } finally {
      setPending(false);
    }
  }

  const fieldFeedback = (field: string) => error?.field === field
    ? { "aria-invalid": true, "aria-describedby": "allocation-error" } as const : {};

  return (
    <form className="allocation-form" method="post" action="/api/lead-management/assign" onSubmit={submit}>
      <input type="hidden" name="lead_id" value={lead.lead_id} />
      <input type="hidden" name="expected_status" value={lead.lead_status} />
      {error && <p id="allocation-error" className="notice" role="alert">{error.message}</p>}
      {!choices.length && <p>No active reps are available.</p>}
      <label>Assign to
        <select name="rep_id" defaultValue="" required {...fieldFeedback("rep_id")}>
          <option value="">Select a rep</option>
          {choices.map((rep) => <option key={rep.user_id} value={rep.user_id}>{rep.display_name}</option>)}
        </select>
      </label>
      <label>Handover note
        <textarea name="handover_note" required maxLength={500} rows={4} {...fieldFeedback("handover_note")} />
      </label>
      <fieldset>
        <legend>Contact deadline (optional)</legend>
        <div className="deadline-fields">
          <label>Sydney date and time
            <input type="datetime-local" name="contact_due" {...fieldFeedback("contact_due")} />
          </label>
          <label>Sydney time zone
            <select name="sydney_offset" defaultValue="" {...fieldFeedback("sydney_offset")}>
              <option value="">Select an offset</option>
              <option value="+10:00">AEST (UTC+10)</option>
              <option value="+11:00">AEDT (UTC+11)</option>
            </select>
          </label>
        </div>
        <p>Choose the Sydney offset in effect at the deadline.</p>
      </fieldset>
      <button className="button primary" type="submit" disabled={pending || !choices.length}>Assign lead</button>
    </form>
  );
}
