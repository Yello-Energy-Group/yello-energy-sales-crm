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

-- Each entry represents one version of a trusted quote. Browser roles cannot set its baseline.
create table yello_rep_private.price_approval_quotes (
 quote_id uuid primary key, lead_id text not null references public.yello_rep_leads,
 rep_id uuid not null references public.yello_rep_memberships, deal_ref text not null,
 system_description text not null, pricing_version text not null, selling_cents integer not null check(selling_cents>0),
 protected_floor_cents integer not null check(protected_floor_cents between 1 and selling_cents),
 created_at timestamptz not null default clock_timestamp(),requested_cents integer check(requested_cents>0 and requested_cents<selling_cents),
 reason text,evidence text,requested_at timestamptz,decision text check(decision in ('Approved','Returned to Rep')),
 decision_note text,decided_by uuid references auth.users,decided_name text,decided_at timestamptz,
 check (num_nonnulls(requested_cents,reason,evidence,requested_at) in (0,4)),
 check (num_nonnulls(decision,decision_note,decided_by,decided_name,decided_at) in (0,5)),
 check (decision is null or requested_at is not null)
);
alter table yello_rep_private.price_approval_quotes enable row level security;
revoke all on yello_rep_private.price_approval_quotes from public,anon,authenticated;
create index on yello_rep_private.price_approval_quotes(rep_id,lead_id);
create function public.yello_price_quotes(p_id uuid default null,p_offset integer default 0)
returns setof jsonb language sql stable security definer set search_path='' as $$
 with viewer as (select public.yello_sales_director_identity() is not null as director,yello_rep_private.has_active_rep_membership() as rep)
 select jsonb_build_object('id',q.quote_id,'deal',q.deal_ref,'client',l.client_display_name,'system',q.system_description,
 'selling',q.selling_cents,'requested',q.requested_cents,'rep',r.display_name,'reason',q.reason,'evidence',q.evidence,
 'submitted',q.requested_at,'decision',q.decision,'decider',q.decided_name,'decided',q.decided_at,
 'can_submit',v.rep and q.rep_id=auth.uid() and l.assigned_rep_id=auth.uid() and q.requested_at is null)
 || case when v.director and q.requested_at is not null then jsonb_build_object('protection',
 case when q.requested_cents<q.protected_floor_cents then 'Below protected floor' else 'Within protected floor' end,
 'version',q.pricing_version,'decision_note',q.decision_note) else '{}'::jsonb end
 from yello_rep_private.price_approval_quotes q join public.yello_rep_leads l using(lead_id)
 join public.yello_rep_memberships r on r.user_id=q.rep_id cross join viewer v
 where yello_rep_private.has_current_session() and (p_id is null or q.quote_id=p_id)
 and (v.director or (v.rep and q.rep_id=auth.uid() and l.assigned_rep_id=auth.uid()))
 order by (q.requested_at is not null and q.decision is null) desc,coalesce(q.decided_at,q.requested_at,q.created_at) desc,q.quote_id
 limit 26 offset greatest(p_offset,0);
$$;
create function public.yello_submit_price_request(p_id uuid,p_cents integer,p_reason text,p_evidence text)
returns text language plpgsql security definer set search_path='' as $$
declare q yello_rep_private.price_approval_quotes;
begin
 select a.* into q from yello_rep_private.price_approval_quotes a join public.yello_rep_leads l using(lead_id)
 join public.yello_rep_memberships r on r.user_id=a.rep_id where a.quote_id=p_id and a.rep_id=auth.uid() and l.assigned_rep_id=auth.uid()
 and r.active for update of a for share of l,r;
 if not found or not yello_rep_private.has_unexpired_allocation_session() then raise insufficient_privilege; end if;
 if p_cents is null or p_cents<=0 or p_cents>=q.selling_cents or coalesce(p_reason,'') not in ('Price Match','Referral Chain','Friends','Repeat Client','Other')
 or coalesce(p_evidence,'') !~ '[^[:space:]]' or length(p_evidence)>1500 then raise invalid_parameter_value; end if;
 if q.requested_at is not null then
  if (q.requested_cents,q.reason,q.evidence)=(p_cents,p_reason,btrim(p_evidence)) then return 'saved'; end if;
  return 'locked';
 end if;
 update yello_rep_private.price_approval_quotes set requested_cents=p_cents,reason=p_reason,evidence=btrim(p_evidence),
 requested_at=clock_timestamp() where quote_id=p_id;
 return 'saved';
end;
$$;
create function public.yello_decide_price_request(p_id uuid,p_decision text,p_note text)
returns text language plpgsql security definer set search_path='' as $$
declare q yello_rep_private.price_approval_quotes; actor text;
begin
 select display_name into actor from yello_rep_private.allocator_grants where user_id=auth.uid() and is_sales_director for share;
 if not found or not yello_rep_private.has_unexpired_allocation_session() then raise insufficient_privilege; end if;
 select * into q from yello_rep_private.price_approval_quotes where quote_id=p_id for update;
 if not yello_rep_private.has_unexpired_allocation_session() then raise insufficient_privilege; end if;
 if q.requested_at is null or coalesce(p_decision,'') not in ('Approved','Returned to Rep') or coalesce(p_note,'') !~ '[^[:space:]]'
 or length(p_note)>1500 then raise invalid_parameter_value; end if;
 if q.decision is not null then
  if (q.decided_by,q.decision,q.decision_note)=(auth.uid(),p_decision,btrim(p_note)) then return 'saved'; end if;
  return 'locked';
 end if;
 update yello_rep_private.price_approval_quotes set decision=p_decision,decision_note=btrim(p_note),decided_by=auth.uid(),
 decided_name=actor,decided_at=clock_timestamp() where quote_id=p_id;
 return 'saved';
end;
$$;
revoke all on function public.yello_price_quotes(uuid,integer),public.yello_submit_price_request(uuid,integer,text,text),public.yello_decide_price_request(uuid,text,text) from public,anon,authenticated;
grant execute on function public.yello_price_quotes(uuid,integer),public.yello_submit_price_request(uuid,integer,text,text),public.yello_decide_price_request(uuid,text,text) to authenticated;
notify pgrst,'reload schema';
commit;
