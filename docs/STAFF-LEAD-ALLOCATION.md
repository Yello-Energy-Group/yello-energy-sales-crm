# First assignment in Sales

Approved 23 December 2026. The existing designated Sales allocator can enter a lead and assign it once to an active rep. Use the full prototype's Lead Creation form. Select the source, rep and handover note. On an uncertain save retry the same form. The rep opens My Leads and sees the original source and note. Qualification and contract preparation keep the same number.

The allocator must have a current original session, an existing allocator designation and no active rep membership. A reviewer designation alone gives no allocation access. The recipient must have active membership and current staff intake access. Only rep-created leads use the original referral and self-generated path. A new allocation writes the original creator, the existing first assignment, the profile and the recipient's staff origin in one transaction. Existing leads cannot be reassigned. Expiry or deactivation blocks reopening. Neither submission nor release authority follows from allocation.

## Protected shared preview

1. Check the source fingerprints on yello-crm-test. Apply [staff-allocation.sql](../supabase/manual-review/staff-allocation.sql) with staff intake paused. No sign-in, actor creation or membership changes are part of installation.
2. [Enable the single allocation entry](../supabase/manual-review/enable-staff-allocation.sql) with the prior scope checks intact. Set SALES_STAFF_ALLOCATION=1 only for the protected codex/signed-sales-handoff preview. Open /prototype-sign-in?view=allocate. No eligible rep means no save.
3. Staff routing and execution grants are independent of the allocator. SALES_STAFF_INTAKE must route the recipient to the staff reader. A pilot routes only the named rep. No automatic grant, reader fallback or replacement for live staff verification.
4. For shutdown remove the allocation flag and revoke execute on public.yello_staff_allocate(uuid,jsonb,uuid,text) from authenticated. The [empty rollback](../supabase/manual-review/rollback-staff-allocation.sql) refuses to remove the schema after any assigned profile exists. Preserve those records and their provenance.

