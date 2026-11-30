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

create table public.yello_sales_access_requests (
  request_id uuid primary key,
  requested_by uuid not null references auth.users,
  requester_name text not null,
  section text not null,
  access_level text not null check (access_level in ('View Only','Work','Approve / Manage')),
  reason text not null,
  created_at timestamptz not null default clock_timestamp(),
  confirmed_by uuid references auth.users,
  confirmer_name text,
  confirmed_at timestamptz,
  check (num_nonnulls(confirmed_by,confirmer_name,confirmed_at) in (0,3))
);
alter table public.yello_sales_access_requests enable row level security;
revoke all on public.yello_sales_access_requests from public,anon,authenticated;
create index on public.yello_sales_access_requests(requested_by,created_at desc);

create function public.yello_access_requests(p_id uuid default null, p_offset integer default 0)
returns setof jsonb language sql stable security definer set search_path='' as $$
 select to_jsonb(r)-'requested_by'-'confirmed_by' from public.yello_sales_access_requests r
 where (p_id is null or request_id=p_id) and yello_rep_private.has_current_session()
 and (public.yello_sales_director_identity() is not null or (requested_by=auth.uid() and yello_rep_private.has_active_rep_membership()))
 order by created_at desc,request_id limit 26 offset greatest(0,p_offset);
$$;
create function public.yello_request_sales_access(p_id uuid,p_section text,p_access text,p_reason text)
returns text language plpgsql security definer set search_path='' as $$
declare actor text;
begin
 select display_name into actor from public.yello_rep_memberships where user_id=auth.uid() and active for share;
 if not found or not yello_rep_private.has_unexpired_allocation_session() then raise insufficient_privilege; end if;
 if p_id is null or coalesce(p_section,'') !~ '[^[:space:]]' or length(p_section)>120 or
    coalesce(p_reason,'') !~ '[^[:space:]]' or length(p_reason)>1000 or
    coalesce(p_access,'') not in ('View Only','Work','Approve / Manage') then raise invalid_parameter_value; end if;
 insert into public.yello_sales_access_requests(request_id,requested_by,requester_name,section,access_level,reason)
 values(p_id,auth.uid(),actor,btrim(p_section),p_access,btrim(p_reason)) on conflict do nothing;
 if not found and not exists(select 1 from public.yello_sales_access_requests where request_id=p_id and requested_by=auth.uid()
   and section=btrim(p_section) and access_level=p_access and reason=btrim(p_reason)) then raise invalid_parameter_value; end if;
 return 'saved';
end;
$$;
create function public.yello_confirm_sales_access(p_id uuid) returns text
language plpgsql security definer set search_path='' as $$
declare actor text; previous timestamptz;
begin
 select display_name into actor from yello_rep_private.allocator_grants where user_id=auth.uid() and is_sales_director for share;
 if not found or not yello_rep_private.has_unexpired_allocation_session() then raise insufficient_privilege; end if;
 select confirmed_at into previous from public.yello_sales_access_requests where request_id=p_id for update;
 if not found then raise invalid_parameter_value; end if;
 if not yello_rep_private.has_unexpired_allocation_session() then raise insufficient_privilege; end if;
 if previous is null then update public.yello_sales_access_requests set confirmed_at=clock_timestamp(),confirmed_by=auth.uid(),
   confirmer_name=actor where request_id=p_id; end if;
 return 'saved';
end;
$$;
revoke all on function public.yello_access_requests(uuid,integer),public.yello_request_sales_access(uuid,text,text,text),public.yello_confirm_sales_access(uuid) from public,anon,authenticated;
grant execute on function public.yello_access_requests(uuid,integer),public.yello_request_sales_access(uuid,text,text,text),public.yello_confirm_sales_access(uuid) to authenticated;
notify pgrst,'reload schema';
commit;
