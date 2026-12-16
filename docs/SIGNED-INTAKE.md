# Signed sales handoff · protected test project

A fully checked signed sale goes directly to Work Management when the assigned rep declares the exact revision. Only a submission with outstanding items needs a Management decision. Preserve the outstanding list after approval. Returning it to the rep creates no order. Existing orders must use the audited crossover correction process. Receipt of an order never releases it to scheduling.

## Evidence boundary

The Sales profile's temporary document preview and the commercial Approved badge cannot create signed submissions. Neither application can insert verified signature evidence from browser state. The two SQL files under supabase/test-only/signed-intake record the test installation and must not be replayed automatically. The original Sales session and an active assignment to the exact rep lead are required. The separate management_scope table is empty until an authoritative decision source designates a reviewer for a submission. Lead allocation, pilot membership and preview admission alone are insufficient.

Before activation, integrate the approved signature completion source and immutable contract location. Require a provider-verified completion reference, signed timestamp, document SHA-256, reliable Sale, Client, lead and submission identities, exact review reference, immutable signed products and prices, and complete document, profile, NMI and finance exception lists. Verify the exception list and signed snapshot before accepting anything into private storage. Use the same sale row lock for revision changes. Do not issue direct table access to the browser, infer a client from a lead number, or invent a completed signature. No signing feed is bundled here.

## Verification

In the hosted profile, open the exact saved lead and client. The final declaration and Submission Approvals use the authenticated endpoint. A missing verified record must show unavailable or empty. Check rep declaration, Management return, approval with open items, retry after a lost response, revocation and exact receipt. Verify signed detail in Work Management with independent scoped access. Existing local prototype interactions outside the hosted build are demonstrations only. This change does not assign Work Management access.

To suspend test actions revoke execute on public.yello_signed_intake(text,text,text,uuid) from authenticated. Retain original documents, declarations, decisions and receipts. Do not deploy this test migration to production.
