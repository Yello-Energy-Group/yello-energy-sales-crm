<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Yello Energy project rules

- Read `PROJECT.md`, `docs/BUSINESS_RULES.md`, `docs/DECISIONS.md` and `docs/OPEN_QUESTIONS.md` before material feature or pricing changes.
- Preserve approved field names and build in small user-reviewed stages.
- Never invent missing prices, rebate rules, commission thresholds or compliance inputs.
- Keep raw inputs, derived values and approvals auditable and distinguishable.
- Reps must not see direct cost, GP values, minimum GP floors, exact stock counts or management-only commission logic.
- Enforce access and pricing protections server-side, not only in the interface.
- Form links belong in role-appropriate dashboard shortcuts, not inside the Lead Creation form.
- Give each lead one server-assigned numeric sequence that never changes. Display its current lifecycle through the prefix `PL`, `NL`, `AL`, `DEAL` or `DC`; new leads start at `PL`.
- Never issue a new number on a stage change. Record each prefix transition in the Activity Log with the previous stage, new stage, timestamp, actor and outcome/reason so dashboards and exports can report both current status and journey history.
- Production lead sequences must be allocated atomically by the database/server, never independently in the browser. Prototype numbers must remain clearly identifiable as review examples until Supabase persistence is connected.
- Treat Lead Management as a high-level register with separate Residential and Commercial views. Keep detailed site fields inside the linked client record; selecting Client Name opens that record.
- Management may see the company-wide lead register and management-only Lead Cost. A rep may receive only leads allocated to that rep and must never have access to change Lead Owner. Enforce this in server queries and Supabase RLS, not only in the interface.
- Lead Management search and date range define the result set for Generate Report. Reports must respect the viewer's role and current Residential or Commercial view.
- Lead Management period counters are Total, New, Approved, Rejected, Nurture and Assigned. Working On It and No Contact roll into Assigned for the overview, and the five status groups must always reconcile to Total Leads.
- Apply reporting dates only through Adjust View. The Rep Name filter includes All, and the Total Leads view shows the number of leads allocated to each rep for the applied period.
- Flag Needs Action when a management-assigned contact deadline is missing or overdue and there is no meaningful client contact or status progression. Approved, Rejected and Nurture are resolved. Never invent a default contact SLA; keep it configurable until approved.
- Keep Total Leads and Lead Allocation by Rep together as a quick board showing total, residential, commercial and Needs Action counts. Use controlled status colours and reveal each rep's status mix on hover.
- Prefer flat, square operational cards with minimal corner rounding in Lead Management.
- Run the relevant validation, TypeScript and production-build checks before handoff.
