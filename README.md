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

Run `pnpm test:rep-leads`, `pnpm typecheck` and `pnpm build` from the repository root. Run `node scripts/validate-rep-signin.mjs` against that build for mocked Auth, lead access, logout and route and asset checks. Add `--browser` with Playwright and Chromium installed to test a browser restart, the manager's allocation form and both reps' views through mock Auth. `YELLO_TEST_CHROMIUM` may point to an existing compatible Chromium executable.

For hosted verification after applying the allocation migration below, set `SUPABASE_PUBLISHABLE_KEY`, `YELLO_REP_QA_A_EMAIL`, `YELLO_REP_QA_A_PASSWORD`, `YELLO_REP_QA_B_EMAIL` and `YELLO_REP_QA_B_PASSWORD` in the current shell using the approved QA credentials. Run `node scripts/validate-rep-signin-live.mjs --live --allocation=unassigned`. The script checks the two original fixtures by reference, the separate allocation fixture and notice, anonymous and other-rep access, protected columns, denied direct writes and revocation after local logout. After an authorised demo allocation, use `--allocation=a` or `--allocation=b` for its expected recipient. The script prints results without credentials or provider response bodies.

With QA B signed in, run [`supabase/tests/rep-signin-inactive.sql`](supabase/tests/rep-signin-inactive.sql) in the verified project's SQL Editor. Enable the project confirmation and supply the approved QA B Auth ID in a local copy. The test verifies that both tables deny reads while QA B's membership is temporarily inactive, then rolls back that change. If QA B is already inactive, add `--inactive-b` to the hosted test command to check that state directly over PostgREST.

## First lead allocation walkthrough

The allocation branch uses the signed-in app above. Sales Management with an explicit allocator grant gets the unassigned queue. Each active Sales Rep gets their assigned leads and their own allocation notices.

### Test project setup

1. Verify the URL is `https://bbkgwqoigmznxirztkii.supabase.co` in the `yello-crm-test` dashboard and confirm the existing rep sign-in migration and two original QA fixtures are present. Enable the transaction-local project confirmation in each SQL file you run. The scripts check the database cluster before reading project data or making changes.
2. Apply [`20261127010000_lead_allocation.sql`](supabase/migrations/20261127010000_lead_allocation.sql) once in that project. Run [`supabase/fixtures/lead-allocation.sql`](supabase/fixtures/lead-allocation.sql) to add `PL-TEST-ALLOC-001`, **Test Allocation Prospect**. The fixture script accepts a rerun while the exact fixture is unassigned and refuses collisions with changed or allocated records.
3. A test-project administrator creates the dedicated synthetic Auth account `sales-allocation-manager@example.test`, confirms it in the Auth dashboard and keeps the credentials in the approved private channel. Copy the confirmed account's exact UUID into a local copy of [`supabase/fixtures/lead-allocation-manager.sql`](supabase/fixtures/lead-allocation-manager.sql) and run it as the database administrator. Keep the filled-in copy local. The grant is bound to the confirmed ID. Use separate QA Auth identities for Sales Management and Sales Rep. The script refuses anyone with a rep membership. Pilot accounts and email-pattern grants are outside this setup.

### Laptop walkthrough

Use the signed-in app launch steps above with this branch checked out. Sign in as the manager and open **Lead Management**. Choose **Allocate lead** for **Test Allocation Prospect**, select a QA rep and enter a short **Handover note**. For a deadline, enter the Sydney date and time and explicitly select **AEST (UTC+10)** or **AEDT (UTC+11)** for that date. On the autumn clock change, the offset identifies which occurrence of a repeated time you mean.

Before allocation, both QA reps should see only their own assigned leads and receive a 404 for `/rep-leads/PL-TEST-ALLOC-001`. Submitting **Assign lead** records the first allocation and removes the lead from the queue. The selected rep sees **Assigned to you** in **My Leads** and the handover as **Next Action** in the lead detail. The contact deadline, if supplied, is shown in Sydney time. The other rep still receives a 404. The normal form commits the allocation. Leave the shared demo fixture unassigned until Patrick is ready to submit it.

### Rollback-only database rehearsal

Run [`supabase/tests/lead-allocation.sql`](supabase/tests/lead-allocation.sql) as the database administrator after setup and before the laptop allocation. Enable the project confirmation in a local copy. The script locates the approved synthetic accounts and fixture, creates disposable `auth.sessions` rows and sets claims only inside its transaction. It checks first and repeated assignments, a stale stage, invalid input, inactive and revoked access, the audit record and notice confidentiality, then rolls back. The rehearsal needs no QA passwords. A fresh Auth login is verified separately through the laptop form.

For the simultaneous assignment check, open two independent administrator `psql` connections to the verified test database. Run [`lead-allocation-race.sql`](supabase/tests/lead-allocation-race.sql) in each connection with the project confirmation enabled. Use the same committed unassigned fixture. Each connection now has its own open transaction and disposable Auth session.

1. In connection A run [`lead-allocation-race-winner.sql`](supabase/tests/lead-allocation-race-winner.sql). It assigns to QA A and verifies one private audit row inside the transaction. Keep A open.
2. While A is open, run [`lead-allocation-race-contender.sql`](supabase/tests/lead-allocation-race-contender.sql) in connection B. It attempts to assign the same lead to QA B, expects SQLSTATE `55P03` after a short lock wait, then rolls back B.
3. Issue `ROLLBACK;` in connection A. If a rehearsal statement fails, roll back any open test transaction. Rerun the unassigned fixture script to confirm that the exact fixture is still unassigned with no allocation record.

To rehearse a stage change holding the same row lock, repeat the race setup. In A's open administrator transaction run `UPDATE public.yello_rep_leads SET lead_status = 'Working On It' WHERE lead_id = 'PL-TEST-ALLOC-001';` in place of the winner file. Run the same contender in B, then roll back A after B rolls back. The single-transaction rehearsal separately verifies the stale result against the changed stage.

To rehearse expiry while waiting, repeat the setup and run the winner in A. In B run [`lead-allocation-expiry-wait.sql`](supabase/tests/lead-allocation-expiry-wait.sql). Leave A open for at least three seconds after B starts waiting, then roll back A before B's 15-second lock timeout. B verifies the denial and checks that both ownership and audit history remain unchanged before rolling back. Repeat with `SET LOCAL yello.race_expiry_source = 'jwt';` in B before running the expiry script to exercise the access token's expiry independently of the database session.

## Week 2 Sales permissions (Task 10)

The Sales permissions sheet identifies Vick and Vinita for the Director view. Sam and Reginald use the Sales Rep view. A Director grant is assigned explicitly to a verified Auth user ID. The app never derives it from a person's name or job title. Rep membership controls the Director's own assigned-lead workflow. The existing allocation-only role retains its unassigned queue.

| Workspace | Sales Rep | Director |
| --- | --- | --- |
| Completed sales | Read sales credited to the rep at completion | Read sales across reps |
| Documents | Download blank shared templates and files for currently assigned clients | Download shared templates and files across Sales |
| Access requests | Request ongoing access and track its status | Confirm the business need and send the request to the Awaiting Administrator stage. An administrator handles the actual grant. |
| Price approvals | Submit a lower-price request for an assigned deal and track the decision | Review the protection check, approve or return the request, and record a private decision note |
| Lead Management | Receive assigned leads in My Leads | Allocate an unassigned lead with a handover note |

The completed-sale register is a read-only Sales view. Reassigning a client changes access to their files immediately. Credit for their completed sale stays with the original rep. Directors continue to approve customer discounts through the existing manual process. The Week 2 Price approvals screen is for synthetic quotes only. Revisit live integration once Vick confirms the source for the lowest authorised price.

### Signed-in Sales operations

Qualifying an assigned lead opens its persistent deal. Each deal follows its current lead assignment and retains its stage, next action and dated contact history. Directors can read the team pipeline. Only the assigned rep can change a deal. A recorded completed sale locks its stage to Sale Won. Dashboard totals and commission statements come from the Sales database. The commission view shows the amount recorded by the controlled publishing source and identifies sales still waiting for a published amount.

Reps and Directors can open the same STC, PRC and vendor calculators. Deal pricing uses the existing server-side package service after the user selects an accessible deal and confirms the site inputs. Training is shared by Sales staff.

For the private test environment, apply `supabase/migrations/20261130050000_sales_pipeline.sql` after the earlier Task 10 migrations. It creates deals for existing Qualified leads without changing lead records. The production build is the signed-in app (`npm run build` and `npm start`). It uses the Supabase project and application origin configured for sign-in.

### Local verification

Use a disposable local database for this walkthrough. The test runner applies the Task 10 migrations in timestamp order after the existing sign-in and allocation migrations, loads both synthetic fixtures twice, and exercises the production Sales app in Chromium. It creates its own QA identities and never needs live credentials or the 60-prospect dataset.

From the repository root, install the project dependencies, run `npm run build`, and use a separate directory for the test dependencies:

```sh
qa_deps=$(mktemp -d)
npm install --prefix "$qa_deps" @electric-sql/pglite@0.6.1 playwright-core
YELLO_QA_TOOLS="$qa_deps" YELLO_TEST_CHROMIUM=/path/to/chromium node scripts/validate-sales-workspaces.mjs
```

The checks cover rep and Director navigation, document downloads, sale details, allocation, approvals, copied links after reassignment and persistence after reopening the test database.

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
