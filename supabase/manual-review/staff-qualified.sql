-- Review only, after staff lead form and rep-upload. No grants or assignments on install.
begin;
set local lock_timeout='2s';
set local search_path=pg_catalog,pg_temp;
do $guard$begin
 if current_user<>'postgres' or (select system_identifier::text from pg_control_system()) is distinct from '7707768362984748398'
 then raise exception 'Wrong target';end if;
end$guard$;

lock table sales_intake.assignment in share row exclusive mode;
do $stage$begin
 if not exists(select from pg_proc where oid='public.yello_staff_lead_form(uuid,jsonb,text)'::regprocedure
    and proowner='postgres'::regrole and prosecdef)
 or exists(select from sales_intake.assignment where authority_ref like 'staff-contract:%')
 then raise exception 'Unexpected staff form or existing staff reservations';end if;
end$stage$;

create table sales_intake.staff_qualified_deal (
  event_id uuid primary key default gen_random_uuid(),
  action_id uuid not null unique,
  lead_id text unique not null references sales_intake.lead_profile(lead_id),
  creation_id uuid unique not null references sales_intake.lead_profile(request_id),
  client_id text not null check(client_id='CID-'||substr(lead_id,4)),
  deal_id text unique not null check(deal_id='DEAL-'||substr(lead_id,4)),
  actor uuid not null references public.yello_rep_memberships(user_id),
  provider_session uuid not null,
  previous_status text not null check(previous_status in ('New Lead','Working On It')),
  lead_status text not null default 'Qualified' check(lead_status='Qualified'),
  initial_stage text not null default 'New Deal' check(initial_stage='New Deal'),
  qualified_at timestamptz not null default clock_timestamp(),
  check(lead_id ~ '^PL-[0-9]{6,16}$' and substr(lead_id,4)::bigint between 1 and 9007199254740991
    and substr(lead_id,4)::bigint not between 9000000 and 9000999
    and lead_id='PL-'||lpad(substr(lead_id,4)::bigint::text,greatest(6,length(substr(lead_id,4)::bigint::text)),'0'))
);
alter table sales_intake.staff_qualified_deal enable row level security;
revoke all on sales_intake.staff_qualified_deal from public,anon,authenticated,service_role;
create trigger keep_qualification before update or delete on sales_intake.staff_qualified_deal
 for each row execute function sales_intake.immutable();

create function public.yello_staff_qualified_deal(p_action text,p_lead text,p_previous text,p_request uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
 a uuid; sid uuid; f record; d sales_intake.staff_qualified_deal%rowtype;
begin
 if p_lead is null or p_lead !~ '^PL-[0-9]{6,16}$'
    or not coalesce((p_action='Qualified' and p_previous in ('New Lead','Working On It') and p_request is not null)
      or (p_action in ('inspect','read') and p_previous is null and p_request is null),false)
 then raise invalid_parameter_value;end if;
 -- Exact existing staff scope, active membership, provider session and JWT expiry.
 perform public.yello_staff_lead_form(null::uuid,null::jsonb,null::text);
 a:=auth.uid();sid:=(auth.jwt()->>'session_id')::uuid;
 if a is null or sid is null or auth.jwt()->>'role' is distinct from 'authenticated'
 then raise insufficient_privilege;end if;
 select l.request_id,l.client_id,r.lead_status,t.ends_at into f
 from sales_intake.lead_profile l join sales_intake.lead_created c using(lead_id)
 join public.yello_rep_leads r using(lead_id)
 join sales_intake.staff_lead_origin o on o.lead_id=l.lead_id and o.request_id=l.request_id and o.actor=a
 join sales_intake.staff_lead_scope t on t.actor=a and t.revoked_at is null
   and t.starts_at<=clock_timestamp() and isfinite(t.ends_at) and t.ends_at>clock_timestamp()
 join public.yello_rep_memberships m on m.user_id=a and m.active
 where l.number between 1 and 9007199254740991 and l.number not between 9000000 and 9000999
  and l.lead_id='PL-'||lpad(l.number::text,greatest(6,length(l.number::text)),'0')
  and l.client_id='CID-'||substr(l.lead_id,4)
  and l.lead_id=p_lead and l.created_by=a and c.actor=a and r.assigned_rep_id=a
  and c.at_time=l.created_at and c.source=l.original->>'leadSource'
  and c.source in ('Yello - Self Generated','Yello - Referral')
  and not exists(select from sales_intake.qa_monday_preflight h where h.lead_id=l.lead_id or h.client_id=l.client_id)
 for update of r for share of o,t,m;
 if not found then raise insufficient_privilege;end if;
 select * into d from sales_intake.staff_qualified_deal where lead_id=p_lead;
 if found then
   if (d.actor,d.creation_id,d.client_id,d.lead_status) is distinct from (a,f.request_id,f.client_id,f.lead_status)
      or (p_action='Qualified' and (d.action_id<>p_request or d.previous_status<>p_previous))
   then raise insufficient_privilege;end if;
 else
   if p_action='read' or f.lead_status is null or f.lead_status not in ('New Lead','Working On It')
    or (p_action='Qualified' and f.lead_status is distinct from p_previous)
    or exists(select from sales_intake.sale where lead_id=p_lead or client_id=f.client_id or sale_id='YEG-'||substr(p_lead,4))
    or exists(select from wm_endpoint.root where client_id=f.client_id or sale_id='YEG-'||substr(p_lead,4))
   then raise insufficient_privilege;end if;
   if p_action='inspect' then
     perform public.yello_staff_lead_form(null::uuid,null::jsonb,null::text);
     if a is distinct from auth.uid() or sid is distinct from (auth.jwt()->>'session_id')::uuid
       or clock_timestamp()>=f.ends_at then raise insufficient_privilege;end if;
     return jsonb_build_object('lead',p_lead,'client',f.client_id,'status',f.lead_status,'canQualify',true);
   end if;
   update public.yello_rep_leads set lead_status='Qualified'
    where lead_id=p_lead and assigned_rep_id=a and lead_status=p_previous;
   if not found then raise insufficient_privilege;end if;
   insert into sales_intake.staff_qualified_deal(action_id,lead_id,creation_id,client_id,deal_id,actor,provider_session,previous_status)
    values(p_request,p_lead,f.request_id,f.client_id,'DEAL-'||substr(p_lead,4),a,sid,p_previous)
    returning * into d;
 end if;
 perform public.yello_staff_lead_form(null::uuid,null::jsonb,null::text);
 if a is distinct from auth.uid() or sid is distinct from (auth.jwt()->>'session_id')::uuid or clock_timestamp()>=f.ends_at
 then raise insufficient_privilege;end if;
 return jsonb_build_object('lead',p_lead,'client',d.client_id,'deal',d.deal_id,'status',d.lead_status,
   'initialStage',d.initial_stage,'qualifiedAt',d.qualified_at,'event',d.event_id,'canQualify',false);
end$$;
revoke all on function public.yello_staff_qualified_deal(text,text,text,uuid) from public,anon,authenticated,service_role;

create function sales_intake.staff_begin_contract(p_action text,p_lead text,p_event uuid)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,pg_temp as $$
declare
 a uuid:=auth.uid(); sid uuid:=(auth.jwt()->>'session_id')::uuid;
 d sales_intake.staff_qualified_deal; s sales_intake.sale; g sales_intake.assignment;
 reserved text; ref text; deadline timestamptz; existing jsonb;
begin
 if p_action is distinct from 'begin-contract' or a is null or sid is null
   or auth.jwt()->>'role' is distinct from 'authenticated' or p_event is null
   or p_lead is null or p_lead !~ '^PL-[0-9]{6,16}$' then raise insufficient_privilege;end if;
 -- The qualification reader locks the lead, confirms the creation audit,
 -- current membership, session and staff scope, and excludes Monday pilot identities.
 existing:=public.yello_staff_qualified_deal('read',p_lead,null,null);
 select * into strict d from sales_intake.staff_qualified_deal
  where event_id=p_event and lead_id=p_lead and actor=a and initial_stage='New Deal' and lead_status='Qualified';
 if existing->>'event' is distinct from p_event::text or existing->>'client' is distinct from d.client_id
    or existing->>'deal' is distinct from d.deal_id then raise insufficient_privilege;end if;
 select ends_at into strict deadline from sales_intake.staff_lead_scope
   where actor=a and starts_at<=clock_timestamp() and ends_at>clock_timestamp() and revoked_at is null for share;
 reserved:='YEG-'||substr(p_lead,4);
 ref:='staff-contract:'||p_event::text;
 if exists(select from wm_endpoint.root where sale_id=reserved or client_id=d.client_id)
   or exists(select from sales_intake.sale where (lead_id=p_lead or client_id=d.client_id) and sale_id<>reserved)
   then raise insufficient_privilege;end if;
 -- A sale row reserves identifiers only. Never create a signed submission,
 -- outcome, declaration, approval, receipt or Work row here.
 select * into s from sales_intake.sale where sale_id=reserved for update;
 if found then
   if (s.lead_id,s.client_id) is distinct from (d.lead_id,d.client_id)
      or exists(select from sales_intake.signed_submission where sale_id=reserved)
      or exists(select from sales_intake.pdf_candidate where sale_id=reserved)
      then raise insufficient_privilege;end if;
   select * into strict g from sales_intake.assignment where sale_id=reserved for share;
   if g.actor is distinct from a or g.authority_ref is distinct from ref or g.revoked is not null or g.starts>clock_timestamp()
      or g.expires is distinct from deadline then raise insufficient_privilege;end if;
 else
   insert into sales_intake.sale(sale_id,client_id,lead_id) values(reserved,d.client_id,p_lead);
   insert into sales_intake.assignment(sale_id,actor,authority_ref,starts,expires)
    values(reserved,a,ref,clock_timestamp(),deadline);
 end if;
 if (select count(*) from jsonb_array_elements(public.yello_assigned_submissions()) v
       where v->>'lead'=p_lead and v->>'client'=d.client_id and v->>'sale'=reserved)<>1
   or existing is distinct from public.yello_staff_qualified_deal('read',p_lead,null,null)
   or a is distinct from auth.uid() or sid is distinct from (auth.jwt()->>'session_id')::uuid
   or deadline<=clock_timestamp() then raise insufficient_privilege;end if;
 return jsonb_build_object('lead',p_lead,'client',d.client_id,'deal',d.deal_id,
   'sale',reserved,'event',p_event,'status','Awaiting signed contract');
exception when no_data_found or too_many_rows then raise insufficient_privilege;
end $$;
revoke all on function sales_intake.staff_begin_contract(text,text,uuid) from public,anon,authenticated,service_role;

create function sales_intake.retire_staff_contract_assignment() returns trigger
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare previous_actor uuid; previous_lead text;
begin
 if tg_table_schema='public' and tg_table_name='yello_rep_leads' then
   if tg_op='UPDATE' and (new.lead_id,new.assigned_rep_id,new.lead_status)
       is not distinct from (old.lead_id,old.assigned_rep_id,old.lead_status) then return null; end if;
   previous_actor:=old.assigned_rep_id;
   previous_lead:=old.lead_id;
 elsif tg_table_schema='sales_intake' and tg_table_name='staff_lead_scope' then
   if tg_op='UPDATE' and new is not distinct from old then return null;end if;
   previous_actor:=old.actor;
 elsif tg_table_schema='public' and tg_table_name='yello_rep_memberships' then
   if tg_op='UPDATE' and new.user_id=old.user_id and new.active then return null;end if;
   previous_actor:=old.user_id;
 else raise insufficient_privilege;
 end if;
 update sales_intake.assignment g set revoked=clock_timestamp()
 from sales_intake.staff_qualified_deal d join sales_intake.sale s
   on s.lead_id=d.lead_id and s.client_id=d.client_id and s.sale_id='YEG-'||substr(d.lead_id,4)
 where g.sale_id=s.sale_id and g.actor=previous_actor and d.actor=g.actor
   and g.authority_ref='staff-contract:'||d.event_id::text and g.revoked is null
   and (previous_lead is null or d.lead_id=previous_lead);
 return null;
end$$;
revoke all on function sales_intake.retire_staff_contract_assignment() from public,anon,authenticated,service_role;
create trigger retire_staff_contract_lead after update or delete on public.yello_rep_leads
 for each row execute function sales_intake.retire_staff_contract_assignment();
create trigger retire_staff_contract_scope after update or delete on sales_intake.staff_lead_scope
 for each row execute function sales_intake.retire_staff_contract_assignment();
create trigger retire_staff_contract_membership after update or delete on public.yello_rep_memberships
 for each row execute function sales_intake.retire_staff_contract_assignment();

-- Reinstating a prior lead owner or extending the staff scope cannot revive this grant.
create function sales_intake.keep_staff_contract_revocation() returns trigger
language plpgsql set search_path=pg_catalog,pg_temp as $$
begin
 if old.authority_ref like 'staff-contract:%' or (tg_op='UPDATE' and new.authority_ref like 'staff-contract:%') then
   if tg_op='DELETE' or old.revoked is not null or new.revoked is null
      or to_jsonb(old)-'revoked' is distinct from to_jsonb(new)-'revoked'
   then raise insufficient_privilege;end if;
 end if;
 if tg_op='DELETE' then return old;end if;
 return new;
end$$;
revoke all on function sales_intake.keep_staff_contract_revocation() from public,anon,authenticated,service_role;
create trigger protect_staff_reservation before update or delete on sales_intake.assignment
 for each row execute function sales_intake.keep_staff_contract_revocation();

create function public.yello_staff_begin_contract(p_lead text) returns jsonb
language plpgsql security definer set search_path=pg_catalog,pg_temp as $entry$
declare q jsonb; r jsonb; actor_id uuid:=auth.uid(); provider_id uuid:=(auth.jwt()->>'session_id')::uuid;
begin
 if actor_id is null or provider_id is null or auth.jwt()->>'role' is distinct from 'authenticated'
 or p_lead is null or p_lead !~ '^PL-[0-9]{6,16}$' then raise insufficient_privilege;end if;
 q:=public.yello_staff_qualified_deal('read',p_lead,null,null);
 if q->>'lead' is distinct from p_lead or q->>'status' is distinct from 'Qualified'
 or q->>'deal' is distinct from ('DEAL-'||substr(p_lead,4)) or q->>'client' is distinct from ('CID-'||substr(p_lead,4))
 or q->>'event' is null then raise insufficient_privilege;end if;
 r:=sales_intake.staff_begin_contract('begin-contract',p_lead,(q->>'event')::uuid);
 if r is distinct from jsonb_build_object('lead',p_lead,'client',q->>'client','deal',q->>'deal',
    'sale','YEG-'||substr(p_lead,4),'event',q->>'event','status','Awaiting signed contract')
 or actor_id is distinct from auth.uid() or provider_id is distinct from (auth.jwt()->>'session_id')::uuid
 or q is distinct from public.yello_staff_qualified_deal('read',p_lead,null,null)
 then raise insufficient_privilege;end if;
 return r;
end $entry$;
revoke all on function public.yello_staff_begin_contract(text) from public,anon,authenticated,service_role;

do $verify$begin
 if (select count(*) from pg_proc p where p.oid in (
    'public.yello_staff_qualified_deal(text,text,text,uuid)'::regprocedure,
    'public.yello_staff_begin_contract(text)'::regprocedure,
    'sales_intake.staff_begin_contract(text,text,uuid)'::regprocedure,
    'sales_intake.retire_staff_contract_assignment()'::regprocedure,
    'sales_intake.keep_staff_contract_revocation()'::regprocedure)
   and p.proowner='postgres'::regrole and p.proconfig=array['search_path=pg_catalog, pg_temp']
   and p.proacl is not null and not exists(select from aclexplode(p.proacl) a where a.grantee<>p.proowner))<>5
 or not exists(select from pg_class where oid='sales_intake.staff_qualified_deal'::regclass and relrowsecurity
    and relowner='postgres'::regrole and relacl is not null and not exists(select from aclexplode(relacl) a where a.grantee<>relowner))
 or exists(select from sales_intake.staff_qualified_deal)
 or exists(select from sales_intake.assignment where authority_ref like 'staff-contract:%')
 then raise exception 'Unexpected staff qualification permissions or reservations';end if;
end$verify$;
commit;
