# Yello Energy Sales CRM and Pricing Platform

## Purpose

Build one connected sales CRM and pricing platform for lead creation, customer records, product pricing, price matching, rebates, commissions and inventory availability. The system should help reps move confidently from first contact to close while protecting gross profit and giving management a complete audit trail.

## First release

1. **Lead Creation** — capture the approved Residential or Commercial lead fields, contact details, files and future Activity Log linkage.
2. **Rep pricelist** — search approved packages and compare up to five complete options.
3. **Price Match** — start from a pricelist package or custom selection, calculate the permitted price and request approval when required.
4. **Small commercial pricing** — support the agreed Talesun and Trina configurations before cabinet-storage pricing.
5. **STC calculators** — separate solar and battery calculations, visible to reps where appropriate and used by the pricing engine.
6. **PRC calculator** — separate compliance-aware calculator; do not merge PRCs automatically without required activity and site inputs.
7. **Inventory availability** — maintain exact management stock states while showing reps only useful availability indicators.
8. **Commission engine** — calculate commission from approved rules without exposing management GP logic.

## User roles

- **Rep:** finds products, compares packages, prepares pricing and submits approval requests.
- **Manager:** maintains pricing inputs, reviews GP, approves exceptions, manages stock and commissions, and audits changes.
- **Administrator:** controls users, roles, reference data and system configuration.

## Core principles

- One calculation engine; different role-based views.
- Approved business rules are deterministic and testable.
- Prices and costs retain source and effective-date history.
- A quote records the exact rule and input versions used at calculation time.
- Reserved stock is separated from allocated and dispatched stock.
- Missing required data blocks approval rather than producing a guessed result.

## Current source material

The existing True Expense workbook and `ChatGPT True Expense Work` Google Sheet contain the current pricing work, inventory references, contractor rates, rebate calculators, commission notes and approved price ladders. They remain validation sources until their rules have been reviewed and migrated.

## Confirmed platform foundation

- **Database, authentication and permissions:** Supabase/PostgreSQL; Aaina owns the initial Supabase setup.
- **Hosting:** Vercel is approved for the deployment stage.
- **Source control:** private GitHub repository at `Yelloenergy/yello-energy-sales-crm`.

The application framework is Next.js with TypeScript.

## Definition of a safe pricing result

A result is usable only when every required input has a known source, the calculation passes the approved GP and approval rules, it can be reproduced from stored inputs and rule versions, protected management values stay hidden from the rep, and rounding/tax treatment follows an approved written rule.

