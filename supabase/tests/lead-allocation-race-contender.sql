-- In connection B, after the winner succeeds and while A is still open.
-- On success this rolls back B. Then manually issue ROLLBACK in A.
set local lock_timeout = '500ms';
set local role authenticated;

do $$
begin
  begin
    perform public.yello_assign_lead(
      'PL-TEST-ALLOC-001', 'New Lead', current_setting('yello.race_rep_b')::uuid,
      'QA race contender handover', null
    );
    raise exception 'Contender completed without contending for the lead lock';
  exception when lock_not_available then
    raise notice 'Contender hit SQLSTATE 55P03 while the winner held the lead lock';
  end;
end;
$$;

rollback;
