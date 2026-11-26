-- Run as the database administrator in verified yello-crm-test after setting up
-- the QA manager grant and the demo fixture. All mutations here roll back.
begin;

-- set local yello.rep_signin_project_url = 'https://bbkgwqoigmznxirztkii.supabase.co';

do $$
declare
  demo constant text := 'PL-TEST-ALLOC-001';
  manager_id uuid;
  rep_a uuid;
  rep_b uuid;
  manager_session uuid := gen_random_uuid();
  a_session uuid := gen_random_uuid();
  b_session uuid := gen_random_uuid();
  manager_claims text;
  a_claims text;
  b_claims text;
  claim_expiry bigint := extract(epoch from now() + interval '30 minutes')::bigint;
  editor_role name := current_user;
  workspace jsonb;
  allocation record;
  test_case record;
begin
  if current_setting('yello.rep_signin_project_url', true)
     is distinct from 'https://bbkgwqoigmznxirztkii.supabase.co'
     or (select system_identifier from pg_catalog.pg_control_system())
        is distinct from 7707768362984748398::bigint then
    raise exception 'Verify the approved yello-crm-test project before running the rehearsal';
  end if;

  select allocator.user_id into strict manager_id
  from yello_rep_private.allocator_grants as allocator
  join auth.users as account on account.id = allocator.user_id
  where account.email = 'sales-allocation-manager@example.test'
    and account.email_confirmed_at is not null and allocator.display_name = 'Test Sales Allocation Manager';

  select rep.user_id into strict rep_a
  from public.yello_rep_memberships as rep
  join public.yello_rep_leads as lead on lead.assigned_rep_id = rep.user_id
  where rep.display_name = 'Test Sales Rep A' and rep.active
    and lead.lead_id = 'PL-TEST-001' and lead.client_display_name = 'Test Client A';
  select rep.user_id into strict rep_b
  from public.yello_rep_memberships as rep
  join public.yello_rep_leads as lead on lead.assigned_rep_id = rep.user_id
  where rep.display_name = 'Test Sales Rep B' and rep.active
    and lead.lead_id = 'PL-TEST-002' and lead.client_display_name = 'Test Client B';

  if manager_id in (rep_a, rep_b) or rep_a = rep_b
     or exists (select 1 from public.yello_rep_memberships where user_id = manager_id)
     or not exists (
       select 1 from public.yello_rep_leads
       where lead_id = demo and assigned_rep_id is null and client_display_name = 'Test Allocation Prospect'
         and lead_status = 'New Lead' and next_action = 'Awaiting assignment'
     ) or exists (select 1 from yello_rep_private.first_allocations where lead_id = demo) then
    raise exception 'Rehearsal requires the distinct QA accounts and untouched demo fixture';
  end if;

  insert into auth.sessions (id, user_id, created_at, updated_at, not_after)
  values (manager_session, manager_id, now(), now(), now() + interval '30 minutes'),
         (a_session, rep_a, now(), now(), now() + interval '30 minutes'),
         (b_session, rep_b, now(), now(), now() + interval '30 minutes');
  manager_claims := jsonb_build_object('sub', manager_id, 'session_id', manager_session, 'role', 'authenticated', 'exp', claim_expiry)::text;
  a_claims := jsonb_build_object('sub', rep_a, 'session_id', a_session, 'role', 'authenticated', 'exp', claim_expiry)::text;
  b_claims := jsonb_build_object('sub', rep_b, 'session_id', b_session, 'role', 'authenticated', 'exp', claim_expiry)::text;

  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', '{}', true);
  if has_function_privilege('public.yello_allocator_identity()', 'execute')
     or has_function_privilege('public.yello_allocation_workspace()', 'execute')
     or has_function_privilege('public.yello_assign_lead(text,text,uuid,text,text)', 'execute')
     or has_function_privilege('public.yello_rep_allocation_notices(text)', 'execute')
     or has_column_privilege('public.yello_rep_leads', 'lead_id', 'select') then
    raise exception 'Anonymous access was broadened';
  end if;
  begin
    perform public.yello_assign_lead(demo, 'New Lead', rep_a, 'Do not assign', null);
    raise exception 'Anonymous callers can assign';
  exception when insufficient_privilege then null;
  end;

  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', a_claims, true);
  if public.yello_allocator_identity() is not null
     or exists (select lead_id from public.yello_rep_leads where lead_id in (demo, 'PL-TEST-002'))
     or not exists (select lead_id from public.yello_rep_leads where lead_id = 'PL-TEST-001')
     or exists (select 1 from public.yello_rep_allocation_notices(demo))
     or has_column_privilege('public.yello_rep_leads', 'assigned_rep_id', 'select')
     or has_table_privilege('public.yello_rep_leads', 'insert,update,delete')
     or has_schema_privilege('yello_rep_private', 'usage') then
    raise exception 'QA A confidentiality or existing ownership failed';
  end if;
  begin
    perform public.yello_allocation_workspace();
    raise exception 'Rep can read the allocator workspace';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.yello_assign_lead(demo, 'New Lead', rep_a, 'Do not assign', null);
    raise exception 'Rep can assign';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claims', b_claims, true);
  if exists (select lead_id from public.yello_rep_leads where lead_id in (demo, 'PL-TEST-001'))
     or not exists (select lead_id from public.yello_rep_leads where lead_id = 'PL-TEST-002')
     or exists (select 1 from public.yello_rep_allocation_notices(demo)) then
    raise exception 'QA B confidentiality or existing ownership failed';
  end if;

  perform set_config('request.jwt.claims', manager_claims, true);
  workspace := public.yello_allocation_workspace();
  if public.yello_allocator_identity() is distinct from 'Test Sales Allocation Manager'
     or jsonb_typeof(workspace -> 'leads') is distinct from 'array'
     or jsonb_typeof(workspace -> 'reps') is distinct from 'array'
     or (workspace -> 'leads' @> jsonb_build_array(jsonb_build_object(
       'lead_id', demo, 'client_display_name', 'Test Allocation Prospect',
       'lead_status', 'New Lead', 'next_action', 'Awaiting assignment'
     ))) is distinct from true
     or workspace -> 'leads' @> '[{"lead_id":"PL-TEST-001"}]'
     or workspace -> 'leads' @> '[{"lead_id":"PL-TEST-002"}]'
     or (workspace -> 'reps' @> jsonb_build_array(
       jsonb_build_object('user_id', rep_a, 'display_name', 'Test Sales Rep A'),
       jsonb_build_object('user_id', rep_b, 'display_name', 'Test Sales Rep B')
     )) is distinct from true
     or exists (select lead_id from public.yello_rep_leads)
     or exists (select display_name from public.yello_rep_memberships) then
    raise exception 'Manager workspace, target options or restricted rep access failed';
  end if;
  begin
    perform 1 from public.yello_rep_allocation_notices(demo);
    raise exception 'Allocator can read rep notices';
  exception when insufficient_privilege then null;
  end;

  for test_case in
    select * from (values
      ('bad/id', 'New Lead', rep_a, 'A note', null::text),
      (demo, 'Invalid stage', rep_a, 'A note', null),
      (demo, 'New Lead', null::uuid, 'A note', null),
      (demo, 'New Lead', rep_a, E' \n\t', null),
      (demo, 'New Lead', rep_a, U&'\00A0\2002', null),
      (demo, 'New Lead', rep_a, repeat('x', 501), null),
      (demo, 'New Lead', rep_a, 'A note', '2027-02-30T13:00+11:00'),
      (demo, 'New Lead', rep_a, 'A note', '2027-06-11T13:00+11:00'),
      (demo, 'New Lead', rep_a, 'A note', '2027-10-03T02:30+10:00')
    ) as invalid(lead_id, lead_status, recipient_id, note, deadline)
  loop
    begin
      perform public.yello_assign_lead(
        test_case.lead_id, test_case.lead_status, test_case.recipient_id, test_case.note, test_case.deadline
      );
      raise exception 'An invalid allocation was accepted';
    exception when invalid_parameter_value then null;
    end;
  end loop;

  -- A subtransaction restores the test-only stage after checking stale form input.
  begin
    perform set_config('role', editor_role, true);
    update public.yello_rep_leads set lead_status = 'Working On It' where lead_id = demo;
    perform set_config('role', 'authenticated', true);
    if public.yello_assign_lead(demo, 'New Lead', rep_a, 'Do not assign', null) is distinct from 'stale' then
      raise exception 'Changed stage was accepted';
    end if;
    raise exception using errcode = 'P0999';
  exception when sqlstate 'P0999' then null;
  end;

  perform set_config('role', editor_role, true);
  update public.yello_rep_memberships set active = false where user_id = rep_b;
  perform set_config('role', 'authenticated', true);
  workspace := public.yello_allocation_workspace();
  if jsonb_typeof(workspace -> 'leads') is distinct from 'array'
     or jsonb_typeof(workspace -> 'reps') is distinct from 'array'
     or (workspace -> 'reps' @> jsonb_build_array(jsonb_build_object('user_id', rep_b))) is distinct from false
     or public.yello_assign_lead(demo, 'New Lead', rep_b, 'Do not assign', null) is distinct from 'rep-unavailable' then
    raise exception 'Inactive target was listed or accepted';
  end if;
  perform set_config('request.jwt.claims', b_claims, true);
  if exists (select lead_id from public.yello_rep_leads where lead_id = 'PL-TEST-002') then
    raise exception 'Inactive QA B can read its leads';
  end if;
  begin
    perform 1 from public.yello_rep_allocation_notices(demo);
    raise exception 'Inactive QA B can read the notices RPC';
  exception when insufficient_privilege then null;
  end;
  perform set_config('role', editor_role, true);
  update public.yello_rep_memberships set active = true where user_id = rep_b;

  -- Run logout-equivalent and grant revocation separately using disposable
  -- sessions and a subtransaction, then restore access for the success check.
  for test_case in select mode from (values ('session'), ('expired'), ('grant')) as revocation(mode)
  loop
    begin
      if test_case.mode = 'session' then
        delete from auth.sessions where id = manager_session;
      elsif test_case.mode = 'expired' then
        update auth.sessions set not_after = now() - interval '1 second' where id = manager_session;
      else
        delete from yello_rep_private.allocator_grants where user_id = manager_id;
      end if;
      perform set_config('role', 'authenticated', true);
      perform set_config('request.jwt.claims', manager_claims, true);
      if public.yello_allocator_identity() is not null then
        raise exception 'Allocator identity survived revocation';
      end if;
      begin
        perform public.yello_allocation_workspace();
        raise exception 'Allocator queue survived revocation';
      exception when insufficient_privilege then null;
      end;
      begin
        perform public.yello_assign_lead(demo, 'New Lead', rep_a, 'Do not assign', null);
        raise exception 'Allocator retained assignment rights after revocation';
      exception when insufficient_privilege then null;
      end;
      raise exception using errcode = 'P0999';
    exception when sqlstate 'P0999' then null;
    end;
  end loop;

  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', jsonb_set(manager_claims::jsonb, '{exp}', '0'::jsonb)::text, true);
  begin
    perform public.yello_assign_lead(demo, 'New Lead', rep_a, 'Do not assign', null);
    raise exception 'A live database session with an expired JWT was able to assign';
  exception when insufficient_privilege then null;
  end;

  -- Roll back each successful AEST allocation before the final AEDT allocation.
  for test_case in
    select * from (values
      ('2027-06-10T13:00+10:00', timestamptz '2027-06-10 03:00:00+00'),
      ('2027-04-04T02:30+10:00', timestamptz '2027-04-03 16:30:00+00')
    ) as aest(deadline, instant)
  loop
    begin
      perform set_config('role', 'authenticated', true);
      perform set_config('request.jwt.claims', manager_claims, true);
      if public.yello_assign_lead(
        demo, 'New Lead', rep_a, repeat('a', 250) || E'\r\n' || repeat('b', 249), test_case.deadline
      ) is distinct from 'assigned' then
        raise exception 'Valid AEST deadline or 500-character multiline note was rejected';
      end if;
      perform set_config('role', editor_role, true);
      select * into strict allocation from yello_rep_private.first_allocations where lead_id = demo;
      if allocation.contact_deadline is distinct from test_case.instant
         or allocation.handover_note is distinct from repeat('a', 250) || E'\n' || repeat('b', 249) then
        raise exception 'Incorrect AEST instant or normalized handover note';
      end if;
      raise exception using errcode = 'P0999';
    exception when sqlstate 'P0999' then null;
    end;
  end loop;

  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', manager_claims, true);
  if public.yello_assign_lead(
    demo, 'New Lead', rep_a, '  Please call about the synthetic enquiry.  ', '2027-04-04T02:30+11:00'
  ) is distinct from 'assigned'
     or public.yello_assign_lead(demo, 'New Lead', rep_b, 'Duplicate', null) is distinct from 'stale'
     or public.yello_assign_lead('PL-TEST-001', 'New Lead', rep_b, 'Original fixture', null) is distinct from 'stale' then
    raise exception 'First assignment or repeated/previously owned lead check failed';
  end if;
  workspace := public.yello_allocation_workspace();
  if jsonb_typeof(workspace -> 'leads') is distinct from 'array'
     or jsonb_typeof(workspace -> 'reps') is distinct from 'array'
     or (workspace -> 'leads' @> jsonb_build_array(jsonb_build_object('lead_id', demo))) is distinct from false then
    raise exception 'Assigned lead is still in the queue';
  end if;

  perform set_config('role', editor_role, true);
  select * into strict allocation from yello_rep_private.first_allocations where lead_id = demo;
  if allocation.manager_id is distinct from manager_id or allocation.recipient_id is distinct from rep_a
     or allocation.handover_note is distinct from 'Please call about the synthetic enquiry.'
     or allocation.contact_deadline is distinct from timestamptz '2027-04-03 15:30:00+00'
     or allocation.assigned_at < transaction_timestamp() then
    raise exception 'The single durable assignment record is incorrect';
  end if;

  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', a_claims, true);
  if not exists (
    select lead_id from public.yello_rep_leads where lead_id = demo and lead_status = 'New Lead'
      and next_action = 'Please call about the synthetic enquiry.'
  ) or not exists (
    select 1 from public.yello_rep_allocation_notices() as notice
    where notice.lead_id = demo and notice.contact_deadline = timestamptz '2027-04-03 15:30:00+00'
      and to_jsonb(notice) - array['lead_id', 'assigned_at', 'contact_deadline'] = '{}'::jsonb
  ) then
    raise exception 'Assigned lead, next action or minimal notice unavailable to QA A';
  end if;
  begin
    perform 1 from yello_rep_private.first_allocations;
    raise exception 'QA A can access the private event';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claims', b_claims, true);
  if exists (select lead_id from public.yello_rep_leads where lead_id = demo)
     or exists (select 1 from public.yello_rep_allocation_notices(demo))
     or exists (select 1 from public.yello_rep_allocation_notices() where lead_id = demo) then
    raise exception 'QA B can read the assigned lead or notice';
  end if;
  perform set_config('role', editor_role, true);
  delete from auth.sessions where id = a_session;
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', a_claims, true);
  if exists (select lead_id from public.yello_rep_leads where lead_id = demo) then
    raise exception 'Revoked QA A can read its lead';
  end if;
  begin
    perform 1 from public.yello_rep_allocation_notices(demo);
    raise exception 'Revoked QA A can read the notices RPC';
  exception when insufficient_privilege then null;
  end;
  perform set_config('role', editor_role, true);
  raise notice 'Allocation access, validation, stale/repeated assignment, audit and notice checks passed';
end;
$$;

rollback;
