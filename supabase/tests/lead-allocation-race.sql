-- Use two independent admin psql connections to verified yello-crm-test.
-- Run this setup in each connection once the fixtures and QA grant exist.
-- It opens a transaction and creates one disposable session per connection.
begin;

-- set local yello.rep_signin_project_url = 'https://bbkgwqoigmznxirztkii.supabase.co';

do $$
declare
  manager_id uuid;
  manager_session uuid := gen_random_uuid();
  rep_a uuid;
  rep_b uuid;
begin
  if current_setting('yello.rep_signin_project_url', true)
     is distinct from 'https://bbkgwqoigmznxirztkii.supabase.co'
     or (select system_identifier from pg_catalog.pg_control_system())
        is distinct from 7707768362984748398::bigint then
    raise exception 'Verify the approved yello-crm-test project before running the race';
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
       where lead_id = 'PL-TEST-ALLOC-001' and assigned_rep_id is null and client_display_name = 'Test Allocation Prospect'
         and lead_status = 'New Lead' and next_action = 'Awaiting assignment'
     ) or exists (select 1 from yello_rep_private.first_allocations where lead_id = 'PL-TEST-ALLOC-001') then
    raise exception 'Race requires the distinct QA accounts and untouched demo fixture';
  end if;
  insert into auth.sessions (id, user_id, created_at, updated_at, not_after)
  values (manager_session, manager_id, now(), now(), now() + interval '30 minutes');
  perform set_config('request.jwt.claims', jsonb_build_object(
    'sub', manager_id, 'session_id', manager_session, 'role', 'authenticated',
    'exp', extract(epoch from now() + interval '30 minutes')::bigint
  )::text, true);
  perform set_config('yello.race_rep_a', rep_a::text, true);
  perform set_config('yello.race_rep_b', rep_b::text, true);
end;
$$;
