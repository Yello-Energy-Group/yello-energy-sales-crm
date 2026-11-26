-- In connection A, after running lead-allocation-race.sql in both connections.
-- Leave this transaction open while running the contender in connection B.
set local role authenticated;
do $$
begin
  if public.yello_assign_lead(
    'PL-TEST-ALLOC-001', 'New Lead', current_setting('yello.race_rep_a')::uuid,
    'QA race winner handover', null
  ) is distinct from 'assigned' then
    raise exception 'Winner could not allocate the fixture';
  end if;
end;
$$;

reset role;
do $$
begin
  if (select count(*) from yello_rep_private.first_allocations where lead_id = 'PL-TEST-ALLOC-001') <> 1
     or not exists (
       select 1 from yello_rep_private.first_allocations
       where lead_id = 'PL-TEST-ALLOC-001' and recipient_id = current_setting('yello.race_rep_a')::uuid
         and manager_id = auth.uid() and contact_deadline is null and handover_note = 'QA race winner handover'
     ) then
    raise exception 'Winner did not write exactly one expected allocation record';
  end if;
  raise notice 'Winner wrote exactly one allocation; leave this transaction open';
end;
$$;
