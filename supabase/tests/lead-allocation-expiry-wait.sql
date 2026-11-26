-- Run in connection B after the shared race setup, while A holds the lead lock.
-- A must roll back after the disposable session expires and before lock_timeout.
-- Uncomment to rehearse expiration of the JWT itself instead of auth.sessions.
-- set local yello.race_expiry_source = 'jwt';
set local lock_timeout = '15s';

do $$
declare
  expiry_source text := coalesce(nullif(current_setting('yello.race_expiry_source', true), ''), 'session');
  expires_at timestamptz := date_trunc('second', clock_timestamp()) + interval '3 seconds';
  editor_role name := current_user;
  claims jsonb := auth.jwt();
begin
  if expiry_source not in ('session', 'jwt') or not exists (
    select 1 from auth.sessions where id::text = claims ->> 'session_id' and user_id = auth.uid()
  ) then
    raise exception 'Run the race setup to create the disposable session first';
  end if;
  if expiry_source = 'jwt' then
    claims := jsonb_set(claims, '{exp}', to_jsonb(extract(epoch from expires_at)::bigint));
    perform set_config('request.jwt.claims', claims::text, true);
  else
    update auth.sessions set not_after = expires_at
    where id::text = claims ->> 'session_id' and user_id = auth.uid();
  end if;

  perform set_config('role', 'authenticated', true);
  if public.yello_allocator_identity() is distinct from 'Test Sales Allocation Manager'
     or clock_timestamp() >= expires_at then
    raise exception 'The allocator must start with a live session';
  end if;
  begin
    perform public.yello_assign_lead(
      'PL-TEST-ALLOC-001', 'New Lead', current_setting('yello.race_rep_b')::uuid,
      'Expired contender must not allocate', null
    );
    raise exception 'The contender returned without rejecting its expired session';
  exception when insufficient_privilege then
    if clock_timestamp() < expires_at then
      raise exception 'The contender was denied before its session expired';
    end if;
  end;

  perform set_config('role', editor_role, true);
  if not exists (
    select 1 from public.yello_rep_leads
    where lead_id = 'PL-TEST-ALLOC-001' and assigned_rep_id is null
      and lead_status = 'New Lead' and next_action = 'Awaiting assignment'
  ) or exists (
    select 1 from yello_rep_private.first_allocations where lead_id = 'PL-TEST-ALLOC-001'
  ) then
    raise exception 'Expiry during the lead lock wait changed ownership or history';
  end if;
  raise notice 'The expired allocator was denied after the wait; ownership and history are unchanged';
end;
$$;

rollback;
