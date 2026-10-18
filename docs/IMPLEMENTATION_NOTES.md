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
