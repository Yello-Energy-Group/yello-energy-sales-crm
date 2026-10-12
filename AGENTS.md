# Yello Energy Sales CRM project instructions

This workspace is for building the **Yello Energy Sales CRM and Pricing Platform**.

## Working approach

- Read `PROJECT.md` before beginning a material feature or changing pricing logic.
- Use `docs/BUSINESS_RULES.md` as the current business-rule register.
- Record accepted product or calculation decisions in `docs/DECISIONS.md`.
- Track unresolved matters in `docs/OPEN_QUESTIONS.md`; never invent missing prices, rebate rules, commission thresholds or compliance inputs.
- Build in small reviewable stages. Stop where the user requests review.
- Keep explanations concise and non-technical unless technical detail is requested.

## Data and calculation safety

- Treat pricing, GP, rebates, commissions, inventory and compliance calculations as high-risk business logic.
- Use deterministic, testable formulas for approvals. AI may explain or assist comparison, but it must not override pricing floors or compliance rules.
- Keep raw inputs, derived values and manual approvals distinguishable and auditable.
- Never hard-code an uncertain value merely to make a screen or calculation work.
- Show missing or ambiguous source data to management and fail safely instead of silently returning a price.
- Preserve formula precision internally. Apply rounding only at the explicitly approved output stage.
- Use supplier prices as supplied; do not add GST unless an approved rule says otherwise.

## Access boundaries

- Reps may see approved selling prices, product availability and permitted alternatives.
- Reps must not see direct cost, GP dollars, GP percentages, minimum GP floors, exact stock counts, dispatch status or management-only commission logic.
- A price below the rep-approved price requires approval.
- Management may see costs, GP logic, rebates, exact inventory states, commissions, audit history and overrides.
- Enforce access in the database and server-side logic, not only by hiding interface elements.

## Sources and delivery

- Preserve provenance for imported inventory prices, contractor rates, rebate rules and commission rules.
- Do not modify a source workbook, Sheet or external system unless explicitly requested.
- Do not expose secrets, credentials or customer data in source control, screenshots, logs or examples.
- The anticipated stack is Next.js, Supabase and Vercel, but confirm it before scaffolding.
- Add automated tests for every approved pricing, GP, rebate, commission and stock-reservation rule.
- Verify role permissions, calculations, failure states and the main user flow before marking a feature complete.

