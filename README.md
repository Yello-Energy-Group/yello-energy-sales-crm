# Yello Energy Sales CRM

## Active product — full Sales CRM prototype

Use the full Sales CRM prototype for development, demos, and acceptance testing. The [verified prototype preview](https://yello-energy-sales-pxh4xcr3h-yello-energy-group.vercel.app) was built on 5 December 2026 with `pnpm build:prototype:hosted`, which runs `scripts/full-prototype.mjs hosted build`. To identify the same build in Vercel, check the build log for that command and the `/lead-creation` and `/lead-management` routes.

`rep-app/` is the deprecated Sales pilot. Its preview is retired. Pilot sign-in and permissions checks cover only that pilot. The 60-prospect demo still uses `scripts/pilot/start-demo.cjs` on its demo branch.

Next.js and TypeScript foundation for Yello Energy's controlled pricing and sales workflow.

## Current review stage

- Approved Field 1 Lead Creation form with Residential and Commercial contact layouts
- Client Name remains above Location; both contact layouts support two contacts and two emails
- Optional multi-file selection rejects filenames that do not contain the client first name plus `bill` or `meter`
- Form links remain outside Lead Creation and will be dashboard shortcuts for management and reps
- Rep-facing approved PV pricelist
- Search by system size, panel brand, inverter brand or configuration
- Residential and commercial PV filters
- Side-by-side comparison for up to five systems
- Custom PV sizing between approved packages with achievable panel counts
- Approved panel and inverter upgrades from the workbook upgrade table
- Checkbox extras with quantity-aware live totals
- Server-side GP Protection for lower-price requests
- Generate Proposal handoff with a system-design upload step
- Battery, combo and C&I sections visibly held back until management approval
- No direct cost, GP, floor pricing or exact inventory quantity exposed in the rep interface

The versioned snapshots in `data/pricing/` are sourced from the current `PV Prices` and `System+AddOns` tabs of `ChatGPT True Expense Work`. They preserve the management-only package inputs plus approved rep-visible upgrade and extra prices. A server-only service validates the sources and returns rep-safe projections through `/api/pricelist` and `/api/pricing-options`; `/api/deal-quote` calculates the live total and checks lower-price requests without returning costs or floor values. Supabase will replace the local snapshots once Aaina's schema and access boundaries are handed over.

## Local development

```bash
pnpm install
pnpm dev
```

Open `http://localhost:3000`.

## Verification

```bash
pnpm typecheck
pnpm test:pricing
pnpm build
```

## Deployment

Vercel is the approved deployment platform. Do not configure production environment variables or connect Supabase until the project handover details and role model are confirmed.
