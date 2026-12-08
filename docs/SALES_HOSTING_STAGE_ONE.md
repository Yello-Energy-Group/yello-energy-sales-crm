# Sales prototype reviewer hosting

The full Sales prototype keeps its existing screens, routes and calculations. Approved reviewers must use separate browser profiles and synthetic workflow data. The hosted build gives each approved reviewer full prototype access, including the management screens.

| Profile | Development | Build | Start | Output |
| --- | --- | --- | --- | --- |
| Rep pilot | `pnpm dev` | `pnpm build` | `pnpm start` | `rep-app/.next` |
| Full local | `pnpm dev:prototype` | `pnpm build:prototype` | `pnpm start:prototype` | `.next` |
| Full reviewer | | `pnpm build:prototype:hosted` | `pnpm start:prototype:hosted` | `.next-hosted` |

`pnpm typecheck` generates and checks each full profile's own Next types under a workspace lock and checks the pilot in a staged copy. Stop full local development before running another full declaration writer. The start commands use an existing build.

## Company-owned Vercel project

Use a dedicated full reviewer project with the repository root, Next.js framework, the lockfile's pinned pnpm, `pnpm install --frozen-lockfile`, build command `pnpm build:prototype:hosted` and output directory `.next-hosted`. Set `YELLO_FULL_BUILD_PROFILE=hosted` in the project build environment so framework detection and the wrapper select the same profile. Keep the pilot project's settings and deployment lifecycle independent.

Configure the hosted app server with the exact allowed HTTPS origin in `YELLO_SALES_REVIEW_ORIGIN`, the approved yello-crm-test origin `https://bbkgwqoigmznxirztkii.supabase.co` in `SUPABASE_URL`, its publishable key in `SUPABASE_PUBLISHABLE_KEY`, and a comma-separated exact list of approved Supabase user UUIDs in `YELLO_SALES_REVIEWER_IDS`. Store the values in project settings. The app sends explicit passwords only to the approved password Auth endpoint. It issues a host-only session cookie, checks the live session and reviewer UUID on protected requests, and signs out the current Supabase session using local scope. Users sharing a device use separate browser profiles.

In the Sales review project's built-in Preview environment, set `YELLO_SALES_REVIEW_ORIGIN=vercel-preview` to use the deployment's generated HTTPS origin. This opt-in requires `VERCEL_ENV` and `VERCEL_TARGET_ENV` to both be exactly `preview`. The Vercel runtime must also identify the approved project and supply the deployment hostname in `VERCEL_URL`. Requests must match that exact Host, and requests that change state must also match its exact HTTPS Origin. Use the explicit HTTPS origin configuration when a fixed origin is required.

The hosted build exposes `/prototype-sign-in`, `/prototype-sign-out` and `/api/prototype-session` through its request gate. Hosted source assets are the 14 versioned paths in `scripts/hosted-public-assets.mjs`. The image optimizer is disabled. Management fixtures can still exist in full browser bundles, so require Vercel Authentication for named reviewers on every Vercel alias and deployment URL, including generated Preview URLs. Before deployment approval, check actual final page, API, RSC, original image, generated asset cache headers and denied reads across those aliases. Verify transport body limits and incomplete sign-in timeouts on Vercel separately.

Apply the guarded, read-only session RPC only after approval and independent confirmation of the target project URL and cluster. Stage one exercises builds and application-server access on loopback with synthetic provider sessions and an isolated PostgreSQL fixture. Browser-local transaction and persistence rules, pricing projection, the trusted Sales-to-Work Management producer, and actual protected Vercel routing are separate release gates.
