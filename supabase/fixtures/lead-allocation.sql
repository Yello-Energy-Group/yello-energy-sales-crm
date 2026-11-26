-- Run only after verifying yello-crm-test. Re-running is safe while this
-- exact fixture remains unassigned. An assigned or changed fixture is refused.
begin;

-- set local yello.rep_signin_project_url = 'https://bbkgwqoigmznxirztkii.supabase.co';

do $$
begin
  if current_setting('yello.rep_signin_project_url', true)
     is distinct from 'https://bbkgwqoigmznxirztkii.supabase.co'
     or (select system_identifier from pg_catalog.pg_control_system())
        is distinct from 7707768362984748398::bigint then
    raise exception 'Verify the approved yello-crm-test project before inserting the fixture';
  end if;

  insert into public.yello_rep_leads (lead_id, assigned_rep_id, client_display_name, lead_status, next_action)
  values ('PL-TEST-ALLOC-001', null, 'Test Allocation Prospect', 'New Lead', 'Awaiting assignment')
  on conflict (lead_id) do nothing;

  perform 1 from public.yello_rep_leads
  where lead_id = 'PL-TEST-ALLOC-001' and assigned_rep_id is null
    and client_display_name = 'Test Allocation Prospect' and lead_status = 'New Lead'
    and next_action = 'Awaiting assignment'
  for update;
  if not found or exists (
    select 1 from yello_rep_private.first_allocations where lead_id = 'PL-TEST-ALLOC-001'
  ) then
    raise exception 'The demo fixture conflicts with an existing or previously allocated record';
  end if;
end;
$$;

commit;
