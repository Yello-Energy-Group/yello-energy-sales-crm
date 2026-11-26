-- Run only in the SQL Editor for yello-crm-test after verifying the project URL.
-- The transaction-local setting records that confirmation. The database
-- independently verifies its cluster identifier before any schema change.
begin;

-- set local yello.rep_signin_project_url = 'https://bbkgwqoigmznxirztkii.supabase.co';

do $$
begin
  if current_setting('yello.rep_signin_project_url', true)
     is distinct from 'https://bbkgwqoigmznxirztkii.supabase.co' then
    raise exception 'Verify the yello-crm-test project URL before applying rep sign-in';
  end if;

  if (select system_identifier from pg_catalog.pg_control_system())
     is distinct from 7707768362984748398::bigint then
    raise exception 'Database cluster does not match the approved yello-crm-test project';
  end if;
end;
$$;

create schema yello_rep_private;
revoke all on schema yello_rep_private from public, anon, authenticated;

create table public.yello_rep_memberships (
  user_id uuid primary key references auth.users (id),
  display_name text not null check (length(trim(display_name)) > 0),
  active boolean not null
);

create table public.yello_rep_leads (
  lead_id text primary key check (lead_id ~ '^[A-Za-z0-9][A-Za-z0-9-]{0,79}$'),
  assigned_rep_id uuid not null references public.yello_rep_memberships (user_id),
  client_display_name text not null check (length(trim(client_display_name)) > 0),
  lead_status text not null check (lead_status in (
    'New Lead', 'Working On It', 'Qualified', 'Nurture', 'Rejected'
  )),
  next_action text not null check (length(trim(next_action)) > 0)
);

create index yello_rep_leads_assigned_rep_id_idx on public.yello_rep_leads (assigned_rep_id);

-- Supabase deletes the corresponding auth.sessions row on local logout.
-- PostgREST validates the access token signature before these policies run.
create function yello_rep_private.has_current_session()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from auth.sessions as session
    where session.user_id = auth.uid()
      and session.id::text = (auth.jwt() ->> 'session_id')
      and (session.not_after is null or session.not_after > statement_timestamp())
  );
$$;

revoke all on function yello_rep_private.has_current_session() from public, anon, authenticated;
grant execute on function yello_rep_private.has_current_session() to authenticated;

revoke all on public.yello_rep_memberships, public.yello_rep_leads from public, anon, authenticated;
grant select (display_name) on public.yello_rep_memberships to authenticated;
grant select (lead_id, client_display_name, lead_status, next_action) on public.yello_rep_leads to authenticated;

alter table public.yello_rep_memberships enable row level security;
alter table public.yello_rep_leads enable row level security;

create policy rep_can_read_own_active_membership on public.yello_rep_memberships
  for select to authenticated
  using (
    user_id = (select auth.uid())
    and active
    and (select yello_rep_private.has_current_session())
  );

-- Look up membership with a narrowly scoped function because authenticated
-- callers have no column privileges for user_id or active.
create function yello_rep_private.has_active_rep_membership()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.yello_rep_memberships as membership
    where membership.user_id = auth.uid() and membership.active
  );
$$;

revoke all on function yello_rep_private.has_active_rep_membership() from public, anon, authenticated;
grant execute on function yello_rep_private.has_active_rep_membership() to authenticated;

create policy rep_can_read_assigned_leads on public.yello_rep_leads
  for select to authenticated
  using (
    assigned_rep_id = (select auth.uid())
    and (select yello_rep_private.has_active_rep_membership())
    and (select yello_rep_private.has_current_session())
  );

commit;
