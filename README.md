# Yello Energy Sales CRM

Next.js and TypeScript foundation for Yello Energy's controlled pricing and sales workflow.

## Signed-in Sales Rep walkthrough

The walkthrough opens with sign-in and gives an active Sales Rep a read-only list and detail view of their assigned leads. Use only the approved synthetic users and leads in the `yello-crm-test` project.

1. In the Supabase dashboard, verify the project's URL is `https://bbkgwqoigmznxirztkii.supabase.co`. In that project's SQL Editor, apply [`supabase/migrations/20261126160000_rep_signin.sql`](supabase/migrations/20261126160000_rep_signin.sql) with the transaction-local project confirmation enabled. The migration and fixture scripts independently check the database cluster identifier before any changes or Auth lookups.
2. Verify the Auth user IDs of the two approved QA accounts in that same dashboard. Fill them into a local copy of [`supabase/fixtures/rep-signin.sql`](supabase/fixtures/rep-signin.sql), enable the project confirmation and run it in the same SQL Editor. The script inserts two assigned synthetic leads and fails if either account or lead would override an existing row.
3. Copy `rep-app/.env.example` to `rep-app/.env.local` and set `SUPABASE_PUBLISHABLE_KEY` to the project's `sb_publishable_` key. Keep this file local. For the loopback walkthrough, open `http://127.0.0.1:3000`, which matches the default `YELLO_APP_ORIGIN`.
4. Use `pnpm install` and `pnpm dev` from the repository root. For the production build, use `pnpm build` and `pnpm start`.

The browser session survives restarts until the Supabase access token expires. A separate HttpOnly cookie contains a constant indicator for up to seven days after expiry so the app can explain why sign-in is required. The indicator grants no access. A confirmed sign-out terminates the current provider session and clears both cookies. Retry sign-out if the provider is unreachable. If Supabase reports the session has ended, the app clears both cookies and prompts for sign-in.

### Verification

Run `pnpm test:rep-leads`, `pnpm typecheck` and `pnpm build` from the repository root. Run `node scripts/validate-rep-signin.mjs` against that build for mocked Auth, lead access, logout and route and asset checks. Add `--browser` with Playwright and Chromium installed to test a browser restart, opening an assigned lead, sign-out, browser storage, history and navigation after the browser expires the access cookie. `YELLO_TEST_CHROMIUM` may point to an existing compatible Chromium executable.

For hosted verification, set `SUPABASE_PUBLISHABLE_KEY`, `YELLO_REP_QA_A_EMAIL`, `YELLO_REP_QA_A_PASSWORD`, `YELLO_REP_QA_B_EMAIL` and `YELLO_REP_QA_B_PASSWORD` in the current shell using the approved QA credentials. Run `node scripts/validate-rep-signin-live.mjs --live`. The script checks both fixtures, anonymous and other-rep access, protected columns, denied writes and access to either table using the same unexpired token after local logout. The script prints check names and results without credentials or response bodies.

With QA B signed in, run [`supabase/tests/rep-signin-inactive.sql`](supabase/tests/rep-signin-inactive.sql) in the verified project's SQL Editor. Enable the project confirmation and supply the approved QA B Auth ID in a local copy. The test verifies that both tables deny reads while QA B's membership is temporarily inactive, then rolls back that change. If QA B is already inactive, add `--inactive-b` to the hosted test command to check that state directly over PostgREST.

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
