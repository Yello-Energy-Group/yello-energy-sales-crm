# Protected Sales preview source

This is an inactive review package for the 1 January 2027 Sydney rehearsal. It does not change app startup, install SQL or provision users. Keep it out of deploy images. The companion package is in the Work handoff under `database/review/protected-preview`. The two packages must advance together.

## Check the source

Run `node verify.mjs` in this directory with the baseline commit available locally. For each named output in `files.json`, `base/` means a file at the pinned Git revision. `source/` means a complete replacement stored here. The file name on the left gives the destination within that component. The hashes cover LF-normalised text and unchanged binary bytes. Identical source may be shared across the two containers. Build only from an explicit file list, never from the repository root.

The rehearsal verified one direct submission, one receipt, one corresponding signed order and a Management read through Job Crossover Check. The preview and server logins have since been retired. The original private build settings are omitted. Tokens enclosed in `@@` identify required private build inputs. Never supply credentials in source, trust client-provided settings or use this package as a production launcher. Keep all deployment and database guards in place.

## Sales

The 187-file allowlist includes scoped navigation, external proposal recording, signed evidence and server-side admission. Keep the upload routes, request limits, session module, proxy, workspace and draft restoration together. A draft key comes only from the authenticated assignment response. Never derive it from the browser or use a saved filename as evidence. The Work package owns the matching SQL. A retry must recover the same receipt for the same signed revision. Outstanding submissions still require independent approval. A saved draft is never a delivery.

The prototype-only assessment and sample prices remain outside this handoff. Do not substitute demo data for authenticated records. Staff must continue preparing proposals externally.

## Rollback

Removing this review directory changes no running application. If a future release uses these inputs, stop new intake first, reconcile each receipt and preserve existing orders. Roll back only to a compatible pinned app, database and private-service set after verifying access and evidence. Never resend historical notices.
