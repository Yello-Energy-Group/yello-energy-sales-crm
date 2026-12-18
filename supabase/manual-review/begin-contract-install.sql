begin;
set local lock_timeout='2s';
set local search_path=pg_catalog,pg_temp;
do $guard$begin
 if current_user<>'postgres' or (select system_identifier::text from pg_control_system()) is distinct from '7707768362984748398'
 or exists(select from sales_intake.assignment where authority_ref like 'begin-contract:%')
 then raise exception 'Wrong target or existing reservations';end if;
end$guard$;
do $entryguard$begin
 if clock_timestamp()>='2026-12-18 23:11:25+11'::timestamptz
 or not exists(select from pg_proc where oid='public.yello_qa_qualified_deal(text,text,text,uuid)'::regprocedure and proowner='postgres'::regrole and prosecdef
 and encode(sha256(convert_to(prosrc,'UTF8')),'hex')='62e13cad069366f267cf714161d61307670d3b154fe56b4b19185b9b33a34e39')
 or (with actual as (select n.nspname||'.'||p.proname as name,encode(sha256(convert_to(replace(p.prosrc,chr(13),''),'UTF8')),'hex') as fingerprint
 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where
 (n.nspname='public' and p.proname in ('yello_assigned_submissions','yello_upload_contract','yello_signed_intake','yello_manual_pdf'))
 or (n.nspname='sales_intake' and p.proname in ('contract_part','record_action','capture_verified'))), expected(name,fingerprint) as (values ('sales_intake.record_action','378d0ab5266be98f226061038a09adb34b43ba03a98216cfaaabe7e14f3a4cfb'),
('public.yello_signed_intake','49b3813c20bc6e8a508e1c63ffe613e3f74fb1f7d07ba290393c5926e41a53d1'),
('sales_intake.capture_verified','92d66b55b289f8d54f64a5d8f14289bbd5c05ad68b9e1741aa40a9a2e0713e33'),
('public.yello_manual_pdf','f9b3869385deff0fa6480bc99f815d4fb0b1a5ca06f16018569d88d7d4334c33'),
('public.yello_assigned_submissions','d6c949e9a3add82de205376d99ab7a828e9d62c487d386a69af80c0f2a92ad46'),
('public.yello_upload_contract','131dd9c505c1fb4a1624c337887f40f44d3d98eb3b320c1de23a19a2eb64dc8e'),
('sales_intake.contract_part','1b46561ef3e9b28708a11cf3912e15d5a655daf1b811b2e1361e3140b76b864a'))  select count(*)<>7 or bool_or(actual.fingerprint is distinct from expected.fingerprint) from actual full join expected using(name))
 or exists(select from sales_intake.qualified_deal)
 then raise exception 'Trial or baseline changed';end if;
end$entryguard$;

create function sales_intake.begin_contract(p_action text,p_lead text,p_event uuid)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,pg_temp as $$
declare
 a uuid:=auth.uid(); sid uuid:=(auth.jwt()->>'session_id')::uuid;
 d sales_intake.qualified_deal; s sales_intake.sale; g sales_intake.assignment;
 reserved text; ref text; deadline timestamptz; existing jsonb;
begin
 if p_action is distinct from 'begin-contract' or a is null or sid is null
   or auth.jwt()->>'role' is distinct from 'authenticated' or p_event is null
   or p_lead is null or p_lead !~ '^PL-9000[0-9]{3}$' then raise insufficient_privilege;end if;
 -- The qualification reader locks the lead, confirms the creation audit,
 -- current membership, session and trial, and excludes Monday pilot identities.
 existing:=public.yello_qa_qualified_deal('read',p_lead,null,null);
 select * into strict d from sales_intake.qualified_deal
  where event_id=p_event and lead_id=p_lead and actor=a and initial_stage='New Deal' and lead_status='Qualified';
 if existing->>'event' is distinct from p_event::text or existing->>'client' is distinct from d.client_id
    or existing->>'deal' is distinct from d.deal_id then raise insufficient_privilege;end if;
 select ends_at into strict deadline from sales_intake.lead_form_trial
   where actor=a and starts_at<=clock_timestamp() and ends_at>clock_timestamp() and revoked_at is null for share;
 reserved:='YEG-'||substr(p_lead,4);
 ref:='begin-contract:'||p_event::text;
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
   if g.actor<>a or g.authority_ref<>ref or g.revoked is not null or g.starts>clock_timestamp()
      or g.expires<>deadline then raise insufficient_privilege;end if;
 else
   insert into sales_intake.sale(sale_id,client_id,lead_id) values(reserved,d.client_id,p_lead);
   insert into sales_intake.assignment(sale_id,actor,authority_ref,starts,expires)
    values(reserved,a,ref,clock_timestamp(),deadline);
 end if;
 if (select count(*) from jsonb_array_elements(public.yello_assigned_submissions()) v
       where v->>'lead'=p_lead and v->>'client'=d.client_id and v->>'sale'=reserved)<>1
   or existing is distinct from public.yello_qa_qualified_deal('read',p_lead,null,null)
   or a is distinct from auth.uid() or sid is distinct from (auth.jwt()->>'session_id')::uuid
   or deadline<=clock_timestamp() then raise insufficient_privilege;end if;
 return jsonb_build_object('lead',p_lead,'client',d.client_id,'deal',d.deal_id,
   'sale',reserved,'event',p_event,'status','Awaiting signed contract');
exception when no_data_found or too_many_rows then raise insufficient_privilege;
end $$;
revoke all on function sales_intake.begin_contract(text,text,uuid) from public,anon,authenticated,service_role;


set local lock_timeout='2s';
lock table sales_intake.assignment in share row exclusive mode;
do $$begin
 if exists(select from sales_intake.assignment where authority_ref like 'begin-contract:%')
 then raise exception 'Reconcile existing reservations first';end if;
end$$;
create function sales_intake.retire_contract_assignment() returns trigger
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare previous_actor uuid; previous_lead text;
begin
 if tg_table_schema='public' and tg_table_name='yello_rep_leads' then
   if tg_op='UPDATE' and (new.lead_id,new.assigned_rep_id,new.lead_status)
       is not distinct from (old.lead_id,old.assigned_rep_id,old.lead_status) then return null; end if;
   previous_actor:=old.assigned_rep_id;
   previous_lead:=old.lead_id;
 elsif tg_table_schema='sales_intake' and tg_table_name='lead_form_trial' then
   if tg_op='UPDATE' and new is not distinct from old then return null;end if;
   previous_actor:=old.actor;
 elsif tg_table_schema='public' and tg_table_name='yello_rep_memberships' then
   if tg_op='UPDATE' and new.user_id=old.user_id and new.active then return null;end if;
   previous_actor:=old.user_id;
 else raise insufficient_privilege;
 end if;
 update sales_intake.assignment g set revoked=clock_timestamp()
 from sales_intake.qualified_deal d join sales_intake.sale s
   on s.lead_id=d.lead_id and s.client_id=d.client_id and s.sale_id='YEG-'||substr(d.lead_id,4)
 where g.sale_id=s.sale_id and g.actor=previous_actor and d.actor=g.actor
   and g.authority_ref='begin-contract:'||d.event_id::text and g.revoked is null
   and (previous_lead is null or d.lead_id=previous_lead);
 return null;
end$$;
revoke all on function sales_intake.retire_contract_assignment() from public,anon,authenticated,service_role;
create trigger retire_reserved_lead after update or delete on public.yello_rep_leads
 for each row execute function sales_intake.retire_contract_assignment();
create trigger retire_reserved_trial after update or delete on sales_intake.lead_form_trial
 for each row execute function sales_intake.retire_contract_assignment();
create trigger retire_reserved_membership after update or delete on public.yello_rep_memberships
 for each row execute function sales_intake.retire_contract_assignment();

-- Reinstating a prior lead owner or extending the trial cannot revive this grant.
create function sales_intake.keep_contract_revocation() returns trigger
language plpgsql set search_path=pg_catalog,pg_temp as $$
begin
 if old.authority_ref like 'begin-contract:%' or (tg_op='UPDATE' and new.authority_ref like 'begin-contract:%') then
   if tg_op='DELETE' or old.revoked is not null or new.revoked is null
      or to_jsonb(old)-'revoked' is distinct from to_jsonb(new)-'revoked'
   then raise insufficient_privilege;end if;
 end if;
 if tg_op='DELETE' then return old;end if;
 return new;
end$$;
revoke all on function sales_intake.keep_contract_revocation() from public,anon,authenticated,service_role;
create trigger protect_reservation before update or delete on sales_intake.assignment
 for each row execute function sales_intake.keep_contract_revocation();


create function public.yello_qa_begin_contract(p_lead text) returns jsonb
language plpgsql security definer set search_path=pg_catalog,pg_temp as $entry$
declare q jsonb; r jsonb; actor_id uuid:=auth.uid(); provider_id uuid:=(auth.jwt()->>'session_id')::uuid;
begin
 if actor_id is null or provider_id is null or auth.jwt()->>'role' is distinct from 'authenticated'
 or p_lead is null or p_lead !~ '^PL-9000[0-9]{3}$' then raise insufficient_privilege;end if;
 q:=public.yello_qa_qualified_deal('read',p_lead,null,null);
 if q->>'lead' is distinct from p_lead or q->>'status' is distinct from 'Qualified'
 or q->>'deal' is distinct from ('DEAL-'||substr(p_lead,4)) or q->>'client' is distinct from ('CID-'||substr(p_lead,4))
 or q->>'event' is null then raise insufficient_privilege;end if;
 r:=sales_intake.begin_contract('begin-contract',p_lead,(q->>'event')::uuid);
 if r is distinct from jsonb_build_object('lead',p_lead,'client',q->>'client','deal',q->>'deal',
    'sale','YEG-'||substr(p_lead,4),'event',q->>'event','status','Awaiting signed contract')
 or actor_id is distinct from auth.uid() or provider_id is distinct from (auth.jwt()->>'session_id')::uuid
 or q is distinct from public.yello_qa_qualified_deal('read',p_lead,null,null)
 then raise insufficient_privilege;end if;
 return r;
end $entry$;
revoke all on function public.yello_qa_begin_contract(text) from public,anon,authenticated,service_role;

grant execute on function public.yello_qa_begin_contract(text) to authenticated;
do $check$begin
 if (select count(*) from pg_proc p where oid in ('public.yello_qa_begin_contract(text)'::regprocedure,'sales_intake.begin_contract(text,text,uuid)'::regprocedure,'sales_intake.keep_contract_revocation()'::regprocedure,'sales_intake.retire_contract_assignment()'::regprocedure)
 and proowner='postgres'::regrole and proacl is not null and proconfig=array['search_path=pg_catalog, pg_temp']
 and not exists(select from aclexplode(proacl) a where a.grantee<>proowner and (p.oid<>'public.yello_qa_begin_contract(text)'::regprocedure or a.grantee<>'authenticated'::regrole or a.is_grantable)))<>4
 or not has_function_privilege('authenticated','public.yello_qa_begin_contract(text)','execute')
 or exists(select from sales_intake.assignment where authority_ref like 'begin-contract:%')
 then raise exception 'Unexpected permission or reservation';end if;
end$check$;
commit;
