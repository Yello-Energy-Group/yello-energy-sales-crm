# Yello Energy CRM implementation notes

## Approved navigation rule

- Do not display a form-link or copy-link action inside Lead Creation.
- Form links will be presented as dashboard shortcuts for management and sales representatives.
- Dashboard visibility and destination access must follow the user role; the Lead Creation form itself remains focused on creating the lead.

## Client Activity Log production controls

- Store one append-only event stream keyed to the permanent Client ID. Do not expose update or delete operations to reps or managers.
- Allocate Event ID and authoritative timestamps on the server. An approved integration may supply its original event time, but the CRM must also retain receipt time and its immutable provider reference.
- Enforce the approved Source values and required fields in the database as well as the application. Browser validation is convenience only.
- Enforce a unique integration identity for each provider/source reference so webhook retries cannot duplicate calls, messages or other external events.
- Enforce the client foreign key. When an external event cannot be matched safely, quarantine it for management review instead of guessing a Client ID.
- Permit corrections only as new linked events. Keep the original event and the correction reason.
- Use Supabase RLS/server-side authorization so management can read the complete timeline while reps receive only the tasks, reminders and next actions permitted for their assigned clients.
- Do not store call recordings or transcripts until the provider, consent, retention and access rules are approved.

## Client Profile handover — 8 November 2026

- The approved Client Register and detailed Client Profile are frozen for this handover. The register is searchable by name, phone, address and suburb, filters by status, and displays 20 clients per scrollable page. The year buttons show only confirmed Won clients by the Deal outcome date; the Deal integration still needs to supply that date.
- The 20 visibly marked `SAMPLE-` clients exist only to review layout and pagination. They are excluded from persisted profiles and cannot be saved as real customer records. Remove the demonstration source when the connected lead register supplies enough records.
- Client Profile creation remains tied to successful Lead creation. Product, Price and Outcome are locked until the signed contract is uploaded. The Client Activity Log stays read-only. Final server-side persistence, authorization, Deal linkage and audit event wiring remain integration work for the developer; the current browser storage is a prototype.
- Final checks passed: `pnpm run test:client-profile`, `pnpm run test:client-activity`, `pnpm run test:lead`, `pnpm run typecheck` and `pnpm run build`. Live browser checks covered status filtering, search, 20-row pagination, detail opening and return, and the compact Last Notes layout.
