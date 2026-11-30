-- Run only in the verified yello-crm-test project.
begin;

-- set local yello.rep_signin_project_url = 'https://bbkgwqoigmznxirztkii.supabase.co';

do $$
begin
  if current_setting('yello.rep_signin_project_url', true)
     is distinct from 'https://bbkgwqoigmznxirztkii.supabase.co'
     or (select system_identifier from pg_catalog.pg_control_system())
        is distinct from 7707768362984748398::bigint then
    raise exception 'Verify the approved yello-crm-test project before applying Sales permissions';
  end if;
end;
$$;

alter table yello_rep_private.allocator_grants add column is_sales_director boolean not null default false;

create function public.yello_sales_director_identity() returns text
language sql stable security definer set search_path='' as $$
  select display_name from yello_rep_private.allocator_grants
  where user_id=auth.uid() and is_sales_director and yello_rep_private.has_current_session();
$$;
revoke all on function public.yello_sales_director_identity() from public, anon, authenticated;
grant execute on function public.yello_sales_director_identity() to authenticated;

create or replace function public.yello_allocator_identity()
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
    and (allocator.is_sales_director or not yello_rep_private.has_active_rep_membership());
$$;

create or replace function public.yello_assign_lead(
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
  director boolean;
begin
  if actor_id is null or not yello_rep_private.has_unexpired_allocation_session() then
    raise exception 'Allocator access required' using errcode = '42501';
  end if;

  -- SHARE locks conflict with deleting the grant or updating target activity.
  select allocator.is_sales_director into director from yello_rep_private.allocator_grants as allocator
  where allocator.user_id = actor_id for share;
  if not found or not yello_rep_private.has_unexpired_allocation_session()
     or (not director and yello_rep_private.has_active_rep_membership()) then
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
  if not yello_rep_private.has_unexpired_allocation_session() or (not director and yello_rep_private.has_active_rep_membership()) then
    raise exception 'Allocator access required' using errcode = '42501';
  end if;
  if not found then
    return 'rep-unavailable';
  end if;

  perform 1 from public.yello_rep_leads as lead
  where lead.lead_id = p_lead_id and lead.assigned_rep_id is null and lead.lead_status = p_expected_status
  for update;
  if not yello_rep_private.has_unexpired_allocation_session() or (not director and yello_rep_private.has_active_rep_membership()) then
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

notify pgrst, 'reload schema';
commit;
