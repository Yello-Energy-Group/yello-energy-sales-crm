# Signed sales handoff · protected test project

## Staff intake candidate

The additional staff files are Electricity Bill, Battery Location and Identification. They require the exact active assignment carrying `staffEvidence: true`. After staff receipt prerequisites, install Work's `database/review/staff-supporting-documents.sql`, `staff-strata.sql` and `staff-design-requirements.sql` in sequence with intake paused. These are protected test candidates. Check the final upload fingerprint before enabling staff intake.

For new staff submissions require PV Design when the signed sale includes panels, Battery Location when it includes a battery and both for a combined system. A verified battery-only sale needs no PV Design. Uncertain or conflicting evidence goes to Management. Never substitute a different document. Preserve the signed original, Meter Pic, Site Legend, applicable Strata Approval, NMI checks and 4 MiB supporting file limit. Each selected file needs its own customer and label filename check, review confirmation and distinct content. The signed submission, rep declaration and Management decision stay separate. A file does not verify identity, the NMI or a location approval by itself.

Editing a source field or adding or removing a product clears completed checks, including the selected NMI source. If the source was selected, warn beside Save until the rep chooses the evidence again. An unverified NMI still routes to Management. Never carry the previous match across edits.

For the protected handoff preview, leave the server variable `SALES_STAFF_INTAKE` unset for the earlier QA flow. For one isolated rep set it to `pilot:` followed by the lowercase SHA-256 hex digest of the canonical Supabase actor UUID. Only that verified session selects staff functions. Other accounts retain the earlier flow. The value `1` selects staff for the whole preview and requires a coordinated cutover. Invalid configuration blocks intake. A rejected request never retries through the other path. Database scope and expiry still apply independently. Production admission remains disabled.

1. Confirm the signed upload, rep verification, assignment selector, session and signed price baseline. Apply [staff lead intake](../supabase/manual-review/staff-lead.sql), then [staff qualification](../supabase/manual-review/staff-qualified.sql) in an authorised test environment. Install Work's `database/review/admin-staff-origin.sql` before admitting staff. No functions are granted on install.
2. With intake paused, reconcile existing numeric IDs across both CRMs, all prefixes, external allocations and imports. Confirm that no other writer can issue these numbers. Reserve 9000000 through 9000999 for QA. The private staff_numbering row requires the verified high number, agreed first and last numbers above it, and the digest of the reviewed reconciliation. No numbers or ranges are configured here. The database checks all eight Sales and Work ID columns plus the profile number at reservation and again at issue. Recognised prefixes determine the high number. A numeric segment in an older reference also blocks reuse, regardless of padding or case. Check the earlier QA sequence limit before enabling staff. Allocation is serialised and stops on conflict or exhaustion. Retries use the original request ID.
3. Limit staff_lead_scope to authorised active reps with a bounded window. Trial identities stay excluded. Only the three staff entry functions may need authenticated execution. No table or internal function access is required. The existing rep list, Lead Form, qualification and Begin Contract actions reuse the same number for PL, CID, DEAL and YEG. Qualification and reservation create no Work order. Signed submissions with outstanding items still require an individually assigned reviewer.
4. Verify a permitted staff workflow through the full preview before any rollout. For rollback, stop new intake, revoke the staff scope and entry function execution, and remove the switch. Keep the allocation history and receipts. Scope changes revoke affected reservations. Restoring access must never revive old assignments or reissue identifiers.

### Closing a timed pilot

Treat the staff window and each review assignment as separate grants. At expiry verify no active contracts or reviewer access remain for the pilot. Retire the pilot membership and reservations, keeping the original rep, declarations, decisions, receipt links and signed versions. Retain the restrictive read policies. Only revoke authenticated execution of the three staff entry functions when no other staff scope needs them. The earlier QA trial uses separate functions. A signed-in individual reviewer who refreshes /approvals after the assignment closes receives a private 403 page with sign-in and sign-out links. API requests and stale decisions still receive a denial without order details.

Remove the pilot selector from the specific preview branch, leaving any earlier QA flow unchanged. If the hosting interface only supports edits, retire the key under an unused name and overwrite the actor digest with a non-sensitive inactive marker. Verify that no effective SALES_STAFF_INTAKE setting remains before rebuilding the preview. Historic builds must still be denied by the database. The test project reserves 9,000,000–9,000,999 for earlier trials and 9,001,000–9,001,009 for the isolated staff pilot. Never move these orders into live operations.

A fully checked signed sale goes directly to Work Management when the assigned rep declares the exact revision. Only a submission with outstanding items needs a Management decision. Preserve the outstanding list after approval. Returning it to the rep creates no order. Existing orders must use the audited crossover correction process. Receipt of an order never releases it to scheduling.

## Evidence boundary

The Sales profile's temporary document preview and the commercial Approved badge cannot create signed submissions. Neither application can insert verified signature evidence from browser state. The four SQL files under supabase/test-only/signed-intake record the test installation and must not be replayed automatically. The original Sales session and an active assignment to the exact sale and saved lead/client pairing are required. The separate management_scope table is empty until an authoritative decision source designates a reviewer for a submission. The final installation replaces both retired pilot references with sales_intake.assignment. Never stop after the first two files. Lead allocation, pilot membership and preview admission alone are insufficient.

Before activation, integrate the approved signature completion source and immutable contract location. Require a provider-verified completion reference, signed timestamp, document SHA-256, reliable Sale, Client, lead and submission identities, exact review reference, immutable signed products and prices, and complete document, profile, NMI and finance exception lists. Verify the exception list and signed snapshot before accepting anything into private storage. Use the same sale row lock for revision changes. Do not issue direct table access to the browser, infer a client from a lead number, or invent a completed signature. No signing feed is bundled here.

## Verification

In the hosted profile, open the exact saved lead and client. The final declaration and Submission Approvals use the authenticated endpoint. A missing verified record must show unavailable or empty. Check rep declaration, Management return, approval with open items, retry after a lost response, revocation and exact receipt. Verify signed detail in Work Management with independent scoped access. Existing local prototype interactions outside the hosted build are demonstrations only. This change does not assign Work Management access.

If a signed handover loses its acknowledgement, the form checks status once under the same assignment. It never automatically repeats a declaration or decision. Only a matching submission, sale, revision, client, kind and exception list can confirm the outcome. A fully checked sale cannot show pending Management approval. If the outcome is still unknown, use Refresh status before deciding whether to retry.

The individually assigned reviewer sees the result of the exact saved decision. The next queue item cannot stand in for that result. An unconfirmed response offers a fresh assignment check and never resubmits the decision. The current binding covers session, submission and revision. Removing an assignment denies decisions. A new assignment to the same reviewer on the same revision does not yet invalidate the original form independently of the session.

To suspend test actions revoke execute on public.yello_signed_intake(text,text,text,uuid) from authenticated. Retain original documents, declarations, decisions and receipts. Do not deploy this test migration to production.

## Test installation and source audit

All four migrations were installed in the shared test project on 16 December 2026. The final seven tables are private and protected by row-level security. Original-user callers can only use the scoped action. The owner-only capture_verified entry point is for already verified events. It does not verify a signature, download a contract or grant anyone authority. It stores a reference and digest of the external original, accepts an exact repeat, rejects conflicting evidence and allows a later pre-handoff submission only after return. A submitted order needs the existing crossover revision path.

The Sales repository specifies an approved e-signature as the conversion event. The client-profile upload builds a temporary object URL. Neither that label, the proposal template nor the retired pilot constitutes verification. No named signing provider, verified completion webhook, signed PDF location, current assignment feed or exception reviewer designation was identified. Do not create these from demo records. Supply a provider-verified signing event and immutable evidence, authoritative current sale assignment with its source and expiry, and a specific reviewer scope for exceptions. Reconcile actual Work Management record access separately. The receiver does not assign roles.

Offline tests exercised this SQL against the matching Work receiver with simulated identities, including return, repeated receipt, conflict, revoked assignment, expired session and retained obligations. The shared project received no synthetic submissions. Positive end-to-end verification is pending the evidence sources.

## Assignment changes and delivery history

Pair the [test-only decision update](../supabase/manual-review/signed-decision-binding.sql) with this Sales build. The update checks the existing function versions and permissions, retains both signatures and requires no grants. Deploy during a quiet test window. A prior form must be reopened. If either side is missing, leave decisions paused and restore the matching build. Do not re-enable unbound approvals.

Both reviewer pages bind the pending revision to its original session, exact items and current assignment. Approval and return recheck that assignment under the sale lock. Reassigning the same reviewer creates a new assignment. A stale form cannot use it. The rep declaration stays separate.

Received means the exact original Work order and receipt exist. A later Work amendment under the same Sales submission preserves that receipt. It does not deliver a second order or confer approval on the amendment. Only Work Job Crossover can apply a replacement contract.

## Staff visit information

For staff assignments only, transcribe Site Visit and Remote Site Visit under the existing review prompts. Start blank and use only documented choices. Recheck after a change. A request, scheduled visit or rep selection alone cannot close the Work inspection check.

Keep staff intake off until the compatible Work Admin reader and the final test-only Work migration `database/review/staff-inspection.sql` are in place. Earlier upload functions reject the additional review field. Reopen the form after activation. If an issue arises, pause intake and keep both the historical and new evidence readable. Ordinary trial submissions omit this field.
