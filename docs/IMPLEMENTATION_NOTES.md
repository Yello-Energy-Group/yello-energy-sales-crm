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

## Reactivation prototype handover

- One management queue serves both Lead Management and Deal Management. Search by client or reference and filter by record type, stage and current rep. Each assignment records its source reference, previous stage and owner, new owner, handover note and date.
- Open records keep their stage. Reopened leads return to Working On It and reopened deals return to Follow Up. A won deal keeps its sale record and gains a linked new deal with a provisional ID. The preview prevents a duplicate follow-up for the same source deal.
- Assignments and history use browser storage. The rep-view link selects a preview rep and is for testing only. Production needs authenticated identities, server-enforced ownership, a shared audit trail and stable Client, Lead and Deal IDs. Monday.com records require a separately verified migration and owner mapping.

## Users, permissions, notifications and activity status

- Users & Access and My Access show the prototype roster, roles, record scope, board permissions and access request flow. Production user provisioning, authentication, MFA and server-side access enforcement are pending. The access register records unresolved source conflicts.
- My Notifications and System Notifications are browser-only inboxes. New leads appear for Admin and Manager. Explicit rep allocations appear only for the incoming owner. The 24-hour reminder runs against the scheduled contact deadline and disappears after meaningful contact, rescheduling or resolution. A reason submitted for a missed contact time goes to the Manager. Bulk imports do not create allocation alerts.
- For later connected workflows, route a request to the person who can decide it and its outcome to the person who must act on it. Price and product exceptions go to the approver, finance work goes to its Finance owner, signed submissions go to the handover owner, and returned submissions or outstanding items go to the assigned rep. Start reminders only when there is an explicit due date and stop once work is done. Connect these to saved workflow records, authenticated recipients and a background scheduler before production.
- Client Activity Log shows the read-only management timeline structure using sample events. Lead history and Reactivation history have local prototype data. A shared, authenticated, append-only client timeline and integration-sourced events are pending.
