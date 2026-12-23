# Qualified deal activity and external proposals

On 23 December 2026 Patrick selected external pricing and proposal preparation for the first staff rollout. In Sales, the assigned rep opens My Leads, checks the saved status and selects Reopen deal on a qualified lead. Choose External proposal, enter the reference from the external system and the next action, then select Add to Deal Activity. Reopen the deal to confirm the latest entry. Record a revised proposal as a new reference and retain earlier entries. Never paste an access link, price or customer document into the reference.

A reference identifies a proposal only. It does not record delivery, acceptance, a signed contract, a sale or a Work order. The signed evidence and submission workflow stays separate. A deal with a reserved contract has read-only activity. No pricing, role, stage change, send or tracking controls are added.

## Protected preview only

Apply [the private migration](../supabase/manual-review/staff-deal-activity.sql) against the matching shared test qualification version. Installation grants no execution. The existing staff intake selector, original provider session, active rep, current staff scope, exact recipient and saved qualification remain mandatory. No access for the allocator or other reps. A separate approved test requires authenticated execution on the staff lead, qualification and activity functions and SALES_STAFF_DEAL_ACTIVITY=1 on the protected preview only. No table access or new contract permission is required.

The database serializes changes against the qualified lead. A retry with the same request and entry returns history without appending it twice. On conflicting changes, reopen the deal before entering anything again. Staff updates remain separate from the original lead and its assignment history.

For shutdown close the staff scope, disable the activity setting and revoke execute on public.yello_staff_deal_activity(text,text,integer,uuid,jsonb) from authenticated. Preserve all existing records and retire other trial permissions only within the same authorised scope. Production accounts, numbering and authority remain separate.
