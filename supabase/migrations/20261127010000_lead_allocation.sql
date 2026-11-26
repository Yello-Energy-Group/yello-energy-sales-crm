-- Run only in the verified yello-crm-test project.
begin;

-- set local yello.rep_signin_project_url = 'https://bbkgwqoigmznxirztkii.supabase.co';

do $$
begin
  if current_setting('yello.rep_signin_project_url', true)
     is distinct from 'https://bbkgwqoigmznxirztkii.supabase.co'
     or (select system_identifier from pg_catalog.pg_control_system())
        is distinct from 7707768362984748398::bigint then
    raise exception 'Verify the approved yello-crm-test project before applying lead allocation';
  end if;
end;
$$;

alter table public.yello_rep_leads alter column assigned_rep_id drop not null;

create table yello_rep_private.allocator_grants (
  user_id uuid primary key references auth.users (id),
  display_name text not null check (char_length(btrim(display_name)) between 1 and 100)
);

create table yello_rep_private.first_allocations (
  lead_id text primary key references public.yello_rep_leads (lead_id),
  manager_id uuid not null references auth.users (id),
  recipient_id uuid not null references public.yello_rep_memberships (user_id),
  handover_note text not null check (
    char_length(handover_note) between 1 and 500
    and handover_note !~ U&'^[[:space:]\00A0\1680\2000-\200A\2028\2029\202F\205F\3000\FEFF]*$'
  ),
  assigned_at timestamptz not null,
  contact_deadline timestamptz
);

alter table yello_rep_private.allocator_grants enable row level security;
alter table yello_rep_private.first_allocations enable row level security;
revoke all on schema yello_rep_private from public, anon, authenticated;
revoke all on yello_rep_private.allocator_grants, yello_rep_private.first_allocations from public, anon, authenticated;

create function public.yello_allocator_identity()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select allocator.display_name
  from yello_rep_private.allocator_grants as allocator
  where allocator.user_id = auth.uid()
    and yello_rep_private.has_current_session()
    and not yello_rep_private.has_active_rep_membership();
$$;

create function public.yello_allocation_workspace()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if public.yello_allocator_identity() is null then
    raise exception 'Allocator access required' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'leads', coalesce((
      select jsonb_agg(jsonb_build_object(
        'lead_id', lead.lead_id,
        'client_display_name', lead.client_display_name,
        'lead_status', lead.lead_status,
        'next_action', lead.next_action
      ) order by lead.lead_id)
      from public.yello_rep_leads as lead
      where lead.assigned_rep_id is null
        and not exists (
          select 1 from yello_rep_private.first_allocations as allocation where allocation.lead_id = lead.lead_id
        )
    ), '[]'::jsonb),
    'reps', coalesce((
      select jsonb_agg(jsonb_build_object(
        'user_id', rep.user_id,
        'display_name', rep.display_name
      ) order by rep.display_name, rep.user_id)
      from public.yello_rep_memberships as rep
      where rep.active
    ), '[]'::jsonb)
  );
end;
$$;

-- Assignment may wait on locks. The original read policy uses the start of
-- the statement, while a write must recheck the current clock after a wait.
create function yello_rep_private.has_unexpired_allocation_session()
returns boolean
language sql
volatile
set search_path = ''
as $$
  select case
    when (auth.jwt() ->> 'exp') ~ '^[0-9]{1,12}$'
    then (auth.jwt() ->> 'exp')::bigint > extract(epoch from clock_timestamp())
    else false
  end and exists (
    select 1
    from auth.sessions as session
    where session.user_id = auth.uid()
      and session.id::text = (auth.jwt() ->> 'session_id')
      and (session.not_after is null or session.not_after > clock_timestamp())
  );
$$;

revoke all on function yello_rep_private.has_unexpired_allocation_session() from public, anon, authenticated;

create function public.yello_assign_lead(
  p_lead_id text,
  p_expected_status text,
  p_rep_id uuid,
  p_handover_note text,
  p_contact_deadline text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_id uuid := auth.uid();
  saved_deadline timestamptz;
  saved_note text;
begin
  if actor_id is null or not yello_rep_private.has_unexpired_allocation_session()
     or yello_rep_private.has_active_rep_membership() then
    raise exception 'Allocator access required' using errcode = '42501';
  end if;

  -- SHARE locks conflict with deleting the grant or updating target activity.
  perform 1 from yello_rep_private.allocator_grants as allocator
  where allocator.user_id = actor_id for share;
  if not found or not yello_rep_private.has_unexpired_allocation_session()
     or yello_rep_private.has_active_rep_membership() then
    raise exception 'Allocator access required' using errcode = '42501';
  end if;

  saved_note := replace(replace(p_handover_note, E'\r\n', E'\n'), E'\r', E'\n');
  if p_lead_id is null or p_lead_id !~ '^[A-Za-z0-9][A-Za-z0-9-]{0,79}$'
     or p_expected_status is null or p_expected_status not in ('New Lead', 'Working On It', 'Qualified', 'Nurture', 'Rejected')
     or p_rep_id is null or saved_note is null
     or char_length(saved_note) not between 1 and 500
     or saved_note ~ U&'^[[:space:]\00A0\1680\2000-\200A\2028\2029\202F\205F\3000\FEFF]*$' then
    raise exception 'Invalid allocation details' using errcode = '22023';
  end if;
  saved_note := regexp_replace(saved_note,
    U&'^[[:space:]\00A0\1680\2000-\200A\2028\2029\202F\205F\3000\FEFF]+|[[:space:]\00A0\1680\2000-\200A\2028\2029\202F\205F\3000\FEFF]+$', '', 'g');

  if p_contact_deadline is not null then
    if p_contact_deadline !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}[+](10|11):00$' then
      raise exception 'Invalid Sydney contact deadline' using errcode = '22023';
    end if;
    begin
      saved_deadline := p_contact_deadline::timestamptz;
    exception when invalid_datetime_format or datetime_field_overflow or invalid_time_zone_displacement_value then
      raise exception 'Invalid Sydney contact deadline' using errcode = '22023';
    end;
    if to_char(saved_deadline at time zone 'Australia/Sydney', 'YYYY-MM-DD"T"HH24:MI')
       is distinct from left(p_contact_deadline, 16) then
      raise exception 'Invalid Sydney contact deadline' using errcode = '22023';
    end if;
  end if;

  perform 1 from public.yello_rep_memberships as rep
  where rep.user_id = p_rep_id and rep.active for share;
  if not yello_rep_private.has_unexpired_allocation_session() or yello_rep_private.has_active_rep_membership() then
    raise exception 'Allocator access required' using errcode = '42501';
  end if;
  if not found then
    return 'rep-unavailable';
  end if;

  perform 1 from public.yello_rep_leads as lead
  where lead.lead_id = p_lead_id and lead.assigned_rep_id is null and lead.lead_status = p_expected_status
  for update;
  if not yello_rep_private.has_unexpired_allocation_session() or yello_rep_private.has_active_rep_membership() then
    raise exception 'Allocator access required' using errcode = '42501';
  end if;
  if not found or exists (
    select 1 from yello_rep_private.first_allocations as allocation where allocation.lead_id = p_lead_id
  ) then
    return 'stale';
  end if;

  update public.yello_rep_leads as lead
  set assigned_rep_id = p_rep_id, next_action = saved_note
  where lead.lead_id = p_lead_id;

  insert into yello_rep_private.first_allocations (
    lead_id, manager_id, recipient_id, handover_note, assigned_at, contact_deadline
  ) values (p_lead_id, actor_id, p_rep_id, saved_note, clock_timestamp(), saved_deadline);

  return 'assigned';
end;
$$;

create function public.yello_rep_allocation_notices(p_lead_id text default null)
returns table (lead_id text, assigned_at timestamptz, contact_deadline timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not yello_rep_private.has_current_session()
     or not yello_rep_private.has_active_rep_membership() then
    raise exception 'Active rep access required' using errcode = '42501';
  end if;
  if p_lead_id is not null and p_lead_id !~ '^[A-Za-z0-9][A-Za-z0-9-]{0,79}$' then
    raise exception 'Invalid lead reference' using errcode = '22023';
  end if;

  return query
    select allocation.lead_id, allocation.assigned_at, allocation.contact_deadline
    from yello_rep_private.first_allocations as allocation
    join public.yello_rep_leads as lead on lead.lead_id = allocation.lead_id
    where lead.assigned_rep_id = auth.uid() and allocation.recipient_id = auth.uid()
      and (p_lead_id is null or allocation.lead_id = p_lead_id)
    order by allocation.lead_id;
end;
$$;

revoke all on function public.yello_allocator_identity(),
  public.yello_allocation_workspace(),
  public.yello_assign_lead(text, text, uuid, text, text),
  public.yello_rep_allocation_notices(text)
  from public, anon, authenticated;

grant execute on function public.yello_allocator_identity(),
  public.yello_allocation_workspace(),
  public.yello_assign_lead(text, text, uuid, text, text),
  public.yello_rep_allocation_notices(text)
  to authenticated;

notify pgrst, 'reload schema';
commit;
