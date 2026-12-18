begin;
set local lock_timeout='2s';
set local search_path=pg_catalog,pg_temp;
do $guard$begin
 if current_user<>'postgres' or (select system_identifier::text from pg_control_system()) is distinct from '7707768362984748398'
 then raise exception 'Wrong target';end if;
end$guard$;
do $stage$begin
 if not exists(select from pg_proc where oid='public.yello_rep_lead_form(uuid,jsonb,text)'::regprocedure
 and proowner='postgres'::regrole and prosecdef and encode(sha256(convert_to(replace(prosrc,chr(13),''),'UTF8')),'hex')='e02ded4ae031054742bba442eb6639b2577fede96e6a9889aa92aecf8d2c7d0c')
 or exists(select from pg_trigger where tgrelid='public.yello_rep_leads'::regclass and not tgisinternal)
 then raise exception 'Lead form or triggers differ';end if;
 execute replace($source$create table sales_intake.qualified_deal (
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
  check(lead_id ~ '^PL-9000[0-9]{3}$')
);
alter table sales_intake.qualified_deal enable row level security;
revoke all on sales_intake.qualified_deal from public,anon,authenticated,service_role;
create trigger keep_qualification before update or delete on sales_intake.qualified_deal
 for each row execute function sales_intake.immutable();

create function public.yello_qa_qualified_deal(p_action text,p_lead text,p_previous text,p_request uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
 a uuid; sid uuid; f record; d sales_intake.qualified_deal%rowtype;
begin
 if p_lead is null or p_lead !~ '^PL-9000[0-9]{3}$'
    or not coalesce((p_action='Qualified' and p_previous in ('New Lead','Working On It') and p_request is not null)
      or (p_action in ('inspect','read') and p_previous is null and p_request is null),false)
 then raise invalid_parameter_value;end if;
 -- Exact existing trial, active membership, provider session and JWT expiry.
 perform public.yello_rep_lead_form(null::uuid,null::jsonb,null::text);
 a:=auth.uid();sid:=(auth.jwt()->>'session_id')::uuid;
 select l.request_id,l.client_id,r.lead_status into f
 from sales_intake.lead_profile l join sales_intake.lead_created c using(lead_id)
 join public.yello_rep_leads r using(lead_id)
 where l.lead_id=p_lead and l.created_by=a and c.actor=a and r.assigned_rep_id=a
  and c.at_time=l.created_at and c.source=l.original->>'leadSource'
  and c.source in ('Yello - Self Generated','Yello - Referral')
  and not exists(select from sales_intake.qa_monday_preflight h where h.lead_id=l.lead_id or h.client_id=l.client_id)
 for update of r;
 if not found then raise insufficient_privilege;end if;
 select * into d from sales_intake.qualified_deal where lead_id=p_lead;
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
     perform public.yello_rep_lead_form(null::uuid,null::jsonb,null::text);
     return jsonb_build_object('lead',p_lead,'client',f.client_id,'status',f.lead_status,'canQualify',true);
   end if;
   update public.yello_rep_leads set lead_status='Qualified'
    where lead_id=p_lead and assigned_rep_id=a and lead_status=p_previous;
   if not found then raise insufficient_privilege;end if;
   insert into sales_intake.qualified_deal(action_id,lead_id,creation_id,client_id,deal_id,actor,provider_session,previous_status)
    values(p_request,p_lead,f.request_id,f.client_id,'DEAL-'||substr(p_lead,4),a,sid,p_previous)
    returning * into d;
 end if;
 perform public.yello_rep_lead_form(null::uuid,null::jsonb,null::text);
 if a is distinct from auth.uid() or sid is distinct from (auth.jwt()->>'session_id')::uuid
 then raise insufficient_privilege;end if;
 return jsonb_build_object('lead',p_lead,'client',d.client_id,'deal',d.deal_id,'status',d.lead_status,
   'initialStage',d.initial_stage,'qualifiedAt',d.qualified_at,'event',d.event_id,'canQualify',false);
end$$;
revoke all on function public.yello_qa_qualified_deal(text,text,text,uuid) from public,anon,authenticated,service_role;
$source$,chr(13),'');
end$stage$;
do $verify$begin
 if not exists(select from pg_proc where oid='public.yello_qa_qualified_deal(text,text,text,uuid)'::regprocedure and prosecdef and proowner='postgres'::regrole
 and proconfig=array['search_path=pg_catalog, pg_temp'] and proacl is not null
 and not exists(select from aclexplode(proacl) a where a.grantee<>proowner)
 and encode(sha256(convert_to(prosrc,'UTF8')),'hex')='134709e4b6e23125d7302d1c5e8e4a4da35e9cd71e24d616f708875963761f38')
 or not exists(select from pg_class where oid='sales_intake.qualified_deal'::regclass and relrowsecurity
 and relowner='postgres'::regrole and relacl is not null and not exists(select from aclexplode(relacl) a where a.grantee<>relowner))
 or exists(select from sales_intake.qualified_deal)
 then raise exception 'Unexpected qualification function, privileges or history';end if;
end$verify$;
commit;
