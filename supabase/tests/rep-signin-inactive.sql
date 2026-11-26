-- In the verified yello-crm-test SQL Editor, enable the project confirmation
-- and provide the approved QA B Auth ID while QA B is signed in. This test
-- temporarily disables the synthetic membership inside a rolled-back transaction.
begin;

-- set local yello.rep_signin_project_url = 'https://bbkgwqoigmznxirztkii.supabase.co';

do $$
declare
  qa_rep_id uuid := null;
  qa_session_id uuid;
  editor_role name := current_user;
begin
  if current_setting('yello.rep_signin_project_url', true)
     is distinct from 'https://bbkgwqoigmznxirztkii.supabase.co'
     or (select system_identifier from pg_catalog.pg_control_system())
        is distinct from 7707768362984748398::bigint then
    raise exception 'Verify the approved yello-crm-test project before testing membership';
  end if;

  perform 1
  from public.yello_rep_memberships as membership
  join public.yello_rep_leads as lead on lead.assigned_rep_id = membership.user_id
  where membership.user_id = qa_rep_id
    and membership.display_name = 'Test Sales Rep B'
    and membership.active
    and lead.lead_id = 'PL-TEST-002'
  for update of membership;
  if not found then
    raise exception 'Supply the approved active QA B account with its synthetic lead';
  end if;

  select session.id into qa_session_id
  from auth.sessions as session
  where session.user_id = qa_rep_id
    and (session.not_after is null or session.not_after > statement_timestamp())
  order by session.created_at desc
  limit 1;
  if qa_session_id is null then
    raise exception 'Sign in as QA B before running the membership test';
  end if;

  perform set_config('request.jwt.claims', jsonb_build_object(
    'sub', qa_rep_id, 'session_id', qa_session_id, 'role', 'authenticated'
  )::text, true);

  perform set_config('role', 'authenticated', true);
  if (select count(display_name) from public.yello_rep_memberships) <> 1
     or (select count(lead_id) from public.yello_rep_leads where lead_id = 'PL-TEST-002') <> 1 then
    raise exception 'Active QA B could not read its membership and assigned lead';
  end if;

  perform set_config('role', editor_role, true);
  update public.yello_rep_memberships set active = false where user_id = qa_rep_id;

  perform set_config('role', 'authenticated', true);
  if exists (select display_name from public.yello_rep_memberships)
     or exists (select lead_id from public.yello_rep_leads) then
    raise exception 'Inactive QA B was able to read rep records';
  end if;
end;
$$;

rollback;
