# Delivery Roadmap

## Phase 0 — Foundation

- Capture permanent instructions and business rules.
- Identify the accepted workbook/Sheet source of truth.
- Confirm the application framework and coordinate the existing Supabase setup with Aaina.
- Use the private GitHub repository and approved Vercel deployment direction.
- Separate approved rules from working assumptions and open questions.

**Exit:** the first release, access boundaries and calculation risks are clear without relying on chat history.

## Phase 1 — Data and calculation specification

- Inventory product and cost fields from the accepted source.
- Specify GP, tax, rounding, STC, battery STC and PRC formulas.
- Specify package compatibility and price effective dates.
- Create signed-off examples and expected results for automated tests.

**Exit:** every required formula has an approved example and no unresolved arithmetic interpretation.

## Phase 2 — Application skeleton

- Create private repository and application.
- Configure authentication, roles and database permissions.
- Add development, preview and production environments.
- Add audit logging and versioned reference-data imports.

**Exit:** a rep and manager can sign in and see only their permitted empty-state areas.

## Phase 3 — Pricelist and comparison

- Build searchable approved pricelist.
- Add filters and availability indicators.
- Compare up to five complete package options.
- Build management pricing maintenance/import review.

**Exit:** a rep can find and compare approved packages without protected values.

## Phase 4 — Price Match and approvals

- Build package/custom configuration selection.
- Run deterministic pricing and GP checks.
- Add approval requests, decisions, comments and audit history.
- Prevent incomplete or below-floor results from bypassing approval.

**Exit:** an approved price can be reproduced and audited from stored inputs.

## Phase 5 — Rebates and commissions

- Add solar STC, battery STC and PRC calculators.
- Integrate only approved rebate treatment into pricing.
- Add versioned commission plans and monthly qualification logic.

**Exit:** rebate and commission outputs reconcile with approved reference cases.

## Phase 6 — Inventory workflow

- Import opening stock.
- Add reservation, allocation, release and dispatch states.
- Show reps only availability indicators.
- Add management adjustments and audit history.

**Exit:** availability reconciles with stock movements and active reservations.

## Later phases

- C&I cabinet storage sizing, compliance and PRC mapping.
- Formal quote/proposal generation.
- Broader CRM pipeline, customer communication and operational integrations.

