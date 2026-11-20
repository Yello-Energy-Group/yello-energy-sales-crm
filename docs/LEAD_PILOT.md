# Sales CRM lead pilot

The two existing lead routes can connect to `yello-crm-test` for this pilot. `/lead-management` serves management and `/rep-leads` serves reps. The integration uses the two staged MCRM records. The register shows their migration references and document counts. Credentials and the private document manifest belong outside the repository.

## Local verification

Run `scripts/pilot/local-postgres.sh` as an unprivileged user with `initdb`, `pg_ctl`, and `psql` on PATH. The script starts its own temporary cluster on a private Unix socket, exercises the migration and rollback with synthetic data, then removes the cluster. Pass `pilot_owner` to exercise a different bootstrap role. All fixture connections ignore inherited PostgreSQL connection settings. In environments that disable Unix sockets, run `scripts/pilot/local-postgres.sh postgres --loopback` to use a temporary loopback port and a freshly generated, cluster-specific SCRAM credential.

Run `scripts/pilot/local-app.sh hosted http` for production HTTP handler checks with mocked Supabase Auth and PostgREST. Run `scripts/pilot/local-app.sh hosted` and `scripts/pilot/local-app.sh prototype` for Chromium and Playwright checks in each mode. Set `CHROMIUM_BIN` when using a headless shell at a different path. The HTTP check uses Python Playwright 1.31 or newer and its Chromium installation (`python3 -m playwright install chromium`), or an installed Chromium selected with `CHROMIUM_BIN`. The Node browser checks resolve Playwright from `CODEX_PRIMARY_RUNTIME_NODE_MODULES`.

## Owner-controlled hosted acceptance

Complete the [trusted dashboard bootstrap](LEAD_PILOT_PROJECT_BOOTSTRAP.md), private source reconciliation, independent review and owner authorization before running any hosted migration or writing any test assignment. The assigned actors must be two designated rep test identities and one management test identity. The second rep needs no sign-in. The runner defers writes if either original owner falls outside the designated test identities. Source mapping and the wider import require separate approval and review.

1. Connect `psql` to the verified direct host `db.bbkgwqoigmznxirztkii.supabase.co` with database `postgres` and `PGSSLMODE=verify-full`. Use the owner's existing secure PostgreSQL credentials. Run `python3 scripts/pilot/verify-document-manifest.py <private-manifest.tsv>` against the owner's supplied reference manifest. The verifier compares all four metadata columns in both directions and reports only the reconciliation result.
2. After owner authorization, apply `supabase/migrations/202611190001_lead_pilot.sql` over that verified connection. The transaction checks the independent dashboard marker before checking the staging schema and the two source rows. An owner manages role membership in `yello_lead_pilot.members` by confirmed existing Auth UUID with an active role and a non-sensitive display label. Assignment choices require `designated_rep = true`.
3. Build the pilot application with `NEXT_PUBLIC_YELLO_LEAD_PILOT=1`. Set `YELLO_PILOT_SUPABASE_URL=https://bbkgwqoigmznxirztkii.supabase.co`, `YELLO_PILOT_PUBLISHABLE_KEY` to the project's `sb_publishable_` key, and `YELLO_PILOT_APP_ORIGIN` to the exact HTTPS origin of the owner-approved test application. An unset mode flag builds the prototype. Sign-in uses existing identities, and sessions end when the access token expires.
4. Use Python with Playwright and Chromium installed for the rendered sign-in and status form checks. Set `CHROMIUM_BIN` to use an existing Chromium binary. From a terminal, execute the owner-run acceptance check with the confirmed UUIDs and the private manifest. The runner prompts for the manager and first rep credentials without echo. It uses separate Auth sessions for direct PostgREST checks and for the app. It follows the app's rendered status form and reloads the detail independently after saving. The runner checks assignment and reassignment with the same rep session, verifies the conflict and identical replay, and then restores both rows and rechecks the exact source manifest.

```sh
python3 scripts/pilot/hosted-acceptance.py --owner-authorized \
  --app-origin "$YELLO_PILOT_APP_ORIGIN" --manifest "$PRIVATE_PILOT_MANIFEST" \
  --manager "$PILOT_MANAGER_UUID" --rep-a "$PILOT_REP_A_UUID" --rep-b "$PILOT_REP_B_UUID"
```

Each rehearsal records a fresh run UUID before writing. The owner SQL checkpoint captures both rows atomically. Status and owner operations tagged with that run advance only the changed row's tracked revision. Correction replay uses the same immutable step and returns the original conflict ID. Restoration checks both expected revisions and the saved status edit event before applying a compensating revision to each row. Audit history remains available to the owner.

If the runner is interrupted or a restoration fails, use the disclosed run UUID to inspect the checkpoint and its audit history with the owner. A response lost after a write may leave a newer revision requiring review. Keep the checkpoint until the owner confirms the changes that belong to the rehearsal. The privileged `yello_lead_pilot.restore_rehearsal(run_uuid, first_expected_revision, second_expected_revision)` uses the two observed rehearsal revisions and rejects later or unrelated changes atomically. Keep the wider import on hold until all technical and hosted acceptance gates pass and the minimum mapping batch has been independently reviewed.

## Local 60-prospect demo

Use branch `demo/sales-crm-60-prospects`, Node 24 and pnpm 10.18.3. Copy `prospects.sqlite` and `publishable.txt` from the existing Windows demo ZIP to `~/.yello-sales-demo/` once. On native Windows this folder is under your user profile. With Ubuntu/WSL it is under your Linux home directory. Set `YELLO_DEMO_DIRECTORY` to use another private directory outside the checkout.

On Windows, run **Update and Start Sales CRM.cmd**. In Ubuntu run these commands from the demo checkout:

```sh
git pull --ff-only
pnpm install --frozen-lockfile
pnpm demo
```

Open `http://127.0.0.1:4173/lead-management` on the same computer. The server binds to loopback. Sign in to the test project as a pilot manager to see the two editable Supabase leads and 58 local read-only prospects. The rep route remains scoped to its hosted assignments. Source data and authentication credentials stay outside Git.
