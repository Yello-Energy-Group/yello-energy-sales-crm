# Yello Energy Sales CRM

Next.js and TypeScript foundation for Yello Energy's controlled pricing and sales workflow.

## Current review stage

- Rep-facing approved PV pricelist
- Search by system size, panel brand, inverter brand or configuration
- Residential and commercial PV filters
- Side-by-side comparison for up to five systems
- Battery, combo and C&I sections visibly held back until management approval
- No direct cost, GP, floor pricing or exact inventory quantity exposed in the rep interface

The temporary PV seed data in `lib/pricelist-data.ts` is sourced from the approved Full GP fields in the `PV Prices` tab of `ChatGPT True Expense Work`. It is a review bridge only. Supabase will replace the local seed once Aaina's schema and access boundaries are handed over.

## Local development

```bash
pnpm install
pnpm dev
```

Open `http://localhost:3000`.

## Verification

```bash
pnpm typecheck
pnpm build
```

## Deployment

Vercel is the approved deployment platform. Do not configure production environment variables or connect Supabase until the project handover details and role model are confirmed.

