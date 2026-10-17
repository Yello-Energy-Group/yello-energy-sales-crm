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
- Run the relevant validation, TypeScript and production-build checks before handoff.
