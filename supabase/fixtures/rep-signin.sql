-- Verify the yello-crm-test project URL and two distinct approved synthetic
-- Auth user IDs in that project's dashboard before uncommenting the setting
-- and replacing both null assignments. Keep the filled-in copy local.
begin;

-- set local yello.rep_signin_project_url = 'https://bbkgwqoigmznxirztkii.supabase.co';

do $$
declare
  active_rep_id uuid := null;
  second_rep_id uuid := null;
begin
  if current_setting('yello.rep_signin_project_url', true)
     is distinct from 'https://bbkgwqoigmznxirztkii.supabase.co' then
    raise exception 'Verify the yello-crm-test project URL before inserting fixtures';
  end if;

  if (select system_identifier from pg_catalog.pg_control_system())
     is distinct from 7707768362984748398::bigint then
    raise exception 'Database cluster does not match the approved yello-crm-test project';
  end if;

  if active_rep_id is null or second_rep_id is null or active_rep_id = second_rep_id then
    raise exception 'Provide the two distinct Auth IDs verified by the operator';
  end if;

  if (select count(*) from auth.users where id in (active_rep_id, second_rep_id)) <> 2 then
    raise exception 'Both approved users must already exist in this project';
  end if;

  insert into public.yello_rep_memberships (user_id, display_name, active)
  values (active_rep_id, 'Test Sales Rep A', true),
         (second_rep_id, 'Test Sales Rep B', true);

  insert into public.yello_rep_leads (
    lead_id, assigned_rep_id, client_display_name, lead_status, next_action
  )
  values ('PL-TEST-001', active_rep_id, 'Test Client A', 'New Lead', 'Review the enquiry'),
         ('PL-TEST-002', second_rep_id, 'Test Client B', 'Working On It', 'Review the follow-up');
end;
$$;

commit;
