-- Administrators only. Verify the confirmed QA identity in the Auth dashboard
-- and copy its exact UUID below. Keep the filled-in copy local.
begin;

-- set local yello.rep_signin_project_url = 'https://bbkgwqoigmznxirztkii.supabase.co';

do $$
declare
  manager_id uuid := null;
begin
  if current_setting('yello.rep_signin_project_url', true)
     is distinct from 'https://bbkgwqoigmznxirztkii.supabase.co'
     or (select system_identifier from pg_catalog.pg_control_system())
        is distinct from 7707768362984748398::bigint then
    raise exception 'Verify the approved yello-crm-test project before granting allocator access';
  end if;

  if not exists (
    select 1 from auth.users
    where id = manager_id and email = 'sales-allocation-manager@example.test'
      and email_confirmed_at is not null
  ) or exists (select 1 from public.yello_rep_memberships where user_id = manager_id) then
    raise exception 'Supply the exact confirmed QA manager ID with no rep membership';
  end if;

  insert into yello_rep_private.allocator_grants (user_id, display_name)
  values (manager_id, 'Test Sales Allocation Manager')
  on conflict (user_id) do nothing;

  if not exists (
    select 1 from yello_rep_private.allocator_grants
    where user_id = manager_id and display_name = 'Test Sales Allocation Manager'
  ) then
    raise exception 'The existing grant does not match the approved QA manager';
  end if;
end;
$$;

commit;
