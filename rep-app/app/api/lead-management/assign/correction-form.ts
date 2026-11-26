import type { RepChoice } from "../../../../lib/supabase";

function escapeHtml(text: string) {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}

// Native POSTs can redisplay invalid drafts without storing them between requests.
export function correctionForm(form: URLSearchParams, client: string, reps: RepChoice[],
  message: string, field: string | undefined, clearRep: boolean) {
  const value = (name: string) => escapeHtml(form.get(name) ?? "");
  const feedback = (name: string) => name === field ? ' aria-invalid="true" aria-describedby="error"' : "";
  const option = (id: string, label: string, selected: boolean) =>
    `<option value="${escapeHtml(id)}"${selected ? " selected" : ""}>${escapeHtml(label)}</option>`;
  const repOptions = reps.map((rep) => option(rep.user_id, rep.display_name, !clearRep && rep.user_id === form.get("rep_id")));
  const offset = form.get("sydney_offset");
  const html = `<!doctype html><html lang="en-AU"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1"><title>Assign to a rep · Yello Sales</title>
    </head><body><main><a href="/lead-management">Lead Management</a>
    <h1>Assign to a rep</h1><p>${escapeHtml(client)} · ${value("lead_id")}</p>
    <p id="error" role="alert">${escapeHtml(message)}</p>
    ${reps.length ? "" : "<p>No active reps are available.</p>"}
    <form method="post" action="/api/lead-management/assign">
    <input type="hidden" name="lead_id" value="${value("lead_id")}">
    <input type="hidden" name="expected_status" value="${value("expected_status")}">
    <p><label>Assign to <select name="rep_id" required${feedback("rep_id")}><option value="">Select a rep</option>${repOptions.join("")}</select></label></p>
    <p><label>Handover note<textarea name="handover_note" required maxlength="500" rows="4"${feedback("handover_note")}>\n${value("handover_note")}</textarea></label></p>
    <fieldset><legend>Contact deadline (optional)</legend>
    <label>Sydney date and time <input type="datetime-local" name="contact_due" value="${value("contact_due")}"${feedback("contact_due")}></label>
    <label>Sydney time zone <select name="sydney_offset"${feedback("sydney_offset")}><option value="">Select an offset</option>
    ${option("+10:00", "AEST (UTC+10)", offset === "+10:00")}${option("+11:00", "AEDT (UTC+11)", offset === "+11:00")}
    </select></label></fieldset><p><button type="submit"${reps.length ? "" : " disabled"}>Assign lead</button></p>
    </form></main></body></html>`;
  return new Response(html, { status: 422, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store" } });
}
