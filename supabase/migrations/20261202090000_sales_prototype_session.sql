-- Run only in the SQL Editor for yello-crm-test after verifying the project URL.
begin;

-- set local yello.sales_prototype_project_url = 'https://bbkgwqoigmznxirztkii.supabase.co';
do $$
begin
  if current_setting('yello.sales_prototype_project_url', true)
     is distinct from 'https://bbkgwqoigmznxirztkii.supabase.co' then
    raise exception 'Verify the yello-crm-test project URL before applying Sales reviewer sign-in';
  end if;

  if (select system_identifier from pg_catalog.pg_control_system())
     is distinct from 7707768362984748398::bigint then
    raise exception 'Database cluster does not match the approved yello-crm-test project';
  end if;
end;
$$;

create function public.yello_sales_prototype_session() returns jsonb
language sql stable security definer set search_path = '' as $$
  with claims as (
    select case when (auth.jwt() ->> 'session_id') ~
      '^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$'
      then (auth.jwt() ->> 'session_id')::uuid end as session_id,
      case when (auth.jwt() ->> 'exp') ~ '^[1-9][0-9]{0,11}$'
      then (auth.jwt() ->> 'exp')::bigint end as expiry
  )
  select jsonb_build_object('actor', s.user_id, 'session_id', s.id, 'expires_at', claims.expiry, 'not_after', s.not_after)
  from claims join auth.sessions as s on s.id = claims.session_id
  where s.user_id = auth.uid() and s.user_id::text = auth.jwt() ->> 'sub'
    and claims.expiry > extract(epoch from statement_timestamp())
    and (s.not_after is null or s.not_after > statement_timestamp());
$$;
revoke execute on function public.yello_sales_prototype_session() from public, anon, service_role;
grant execute on function public.yello_sales_prototype_session() to authenticated;

commit;
