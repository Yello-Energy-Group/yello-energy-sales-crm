# Yello Energy Sales CRM

Next.js and TypeScript foundation for Yello Energy's controlled pricing and sales workflow.

## Signed-in Sales Rep walkthrough

The walkthrough opens with sign-in and gives an active Sales Rep a read-only list and detail view of their assigned leads. Use only the approved synthetic users and leads in the `yello-crm-test` project.

1. In the Supabase dashboard, verify the project's URL is `https://bbkgwqoigmznxirztkii.supabase.co`. In that project's SQL Editor, apply [`supabase/migrations/20261126160000_rep_signin.sql`](supabase/migrations/20261126160000_rep_signin.sql) with the transaction-local project confirmation enabled.
2. Verify the Auth user IDs of two approved synthetic accounts in that same dashboard. Fill them into a local copy of [`supabase/fixtures/rep-signin.sql`](supabase/fixtures/rep-signin.sql), enable the project confirmation and run it in the same SQL Editor. The script inserts two assigned synthetic leads and fails if either account or lead would override an existing row.
3. Copy `rep-app/.env.example` to `rep-app/.env.local` and set `SUPABASE_PUBLISHABLE_KEY` to the project's `sb_publishable_` key. Keep this file local. For the loopback walkthrough, open `http://127.0.0.1:3000`, which matches the default `YELLO_APP_ORIGIN`.
4. Use `pnpm install` and `pnpm dev` from the repository root. For the production build, use `pnpm build` and `pnpm start`.

The browser session survives restarts until the Supabase access token expires. Sign in again after expiry. The application keeps only the access token in a persistent HttpOnly cookie. A successful sign-out terminates the current provider session. If the provider is unreachable before expiry, retry sign-out. After expiry, the application clears the credential and prompts for sign-in.

### Verification

Run `pnpm test:rep-leads`, `pnpm typecheck` and `pnpm build` from the repository root. Run `node scripts/validate-rep-signin.mjs` against that build for mocked Auth, lead access, logout and route and asset checks. Add `--browser` with Playwright and Chromium installed to test a browser restart, opening an assigned lead, signing out and verifying browser storage and history. `YELLO_TEST_CHROMIUM` may point to an existing compatible Chromium executable.

For a hosted check, use only the approved test accounts and confirm each sees its own fixture. The other fixture's direct detail URL must return an unavailable page. After sign-out, reopen the original lead URL and confirm sign-in is required. To check the database boundary directly, use the same short-lived test access token against the two tables before and after local logout. After logout both queries must return zero rows or a denial, even if the JWT has time left. A rep can select only `display_name` from memberships and `lead_id`, `client_display_name`, `lead_status` and `next_action` from leads. Reads of internal columns and write requests must be denied.

## Original handoff reference

The approved prototype remains available at handoff revision `d460ffdd3c10e41593dcda762027b566432ed2bb`. Its screens, fixtures and pricing handlers sit outside the signed-in build.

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

### Handoff source checks

```bash
pnpm typecheck
pnpm test:pricing
```
