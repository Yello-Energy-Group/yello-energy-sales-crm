-- Shared test candidate only. Deliberately no execution grant on install.
begin;
set local lock_timeout='3s';
set local search_path=pg_catalog,pg_temp;
do $pin$begin
 if current_user<>'postgres' or (select system_identifier::text from pg_control_system()) is distinct from '7707768362984748398'
 or not exists(select from pg_proc where oid='public.yello_staff_qualified_deal(text,text,text,uuid)'::regprocedure
 and proowner='postgres'::regrole and prosecdef and encode(sha256(convert_to(prosrc,'UTF8')),'hex')='195c94f958723e1a8597beeca1b7885872a6b9b9b6dfc8acbe066102e4f55c05')
 then raise exception 'Unexpected test qualification baseline';end if;
end $pin$;

create table sales_intake.staff_deal_activity(
 qualification uuid not null references sales_intake.staff_qualified_deal(event_id),
 revision integer not null check(revision>0),
 request_id uuid not null,
 actor uuid not null references public.yello_rep_memberships(user_id),
 provider_session uuid not null,
 recorded_at timestamptz not null default clock_timestamp(),
 entry jsonb not null check(jsonb_typeof(entry)='object'),
 primary key(qualification,revision),unique(actor,request_id)
);
alter table sales_intake.staff_deal_activity enable row level security;
revoke all on sales_intake.staff_deal_activity from public,anon,authenticated,service_role;
create trigger keep_deal_activity before update or delete on sales_intake.staff_deal_activity
 for each row execute function sales_intake.immutable();

create function public.yello_staff_deal_activity(p_lead text,p_deal text,p_before integer,p_request uuid,p_entry jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $activity$
declare q jsonb; qid uuid; a uuid:=auth.uid(); sid uuid:=(auth.jwt()->>'session_id')::uuid;
 latest integer; prior sales_intake.staff_deal_activity%rowtype; history jsonb; locked boolean;
begin
 if a is null or sid is null or p_lead is null or p_deal is distinct from 'DEAL-'||substr(p_lead,4)
 or not has_function_privilege('authenticated','public.yello_staff_qualified_deal(text,text,text,uuid)','execute')
 or not has_function_privilege('authenticated','public.yello_staff_lead_form(uuid,jsonb,text)','execute')
 then raise insufficient_privilege;end if;
 -- Reuse the current-session, membership, assignment, creator and qualification check.
 -- It locks the same lead row as qualification and Begin Contract.
 q:=public.yello_staff_qualified_deal('read',p_lead,null,null);
 qid:=(q->>'event')::uuid;
 if qid is null or q->>'deal' is distinct from p_deal or q->>'lead' is distinct from p_lead
 or q->>'status' is distinct from 'Qualified' then raise insufficient_privilege;end if;
 select exists(select from sales_intake.sale where lead_id=p_lead or client_id=q->>'client' or sale_id='YEG-'||substr(p_lead,4))
 or exists(select from wm_endpoint.root where client_id=q->>'client' or sale_id='YEG-'||substr(p_lead,4)) into locked;
 select coalesce(max(revision),0) into latest from sales_intake.staff_deal_activity where qualification=qid;
 if p_request is not null or p_entry is not null or p_before is not null then
  if p_request is null or p_entry is null or p_before is null or p_before<0
  or jsonb_typeof(p_entry)<>'object' or octet_length(p_entry::text)>12000
  or not (p_entry ?& array['type','text','next','reason','date'])
  or p_entry-array['type','text','next','reason','date','reference']<>'{}'::jsonb
  or exists(select from jsonb_each(p_entry) e where jsonb_typeof(e.value)<>'string'
     or (p_entry->>e.key)<>btrim(p_entry->>e.key) or (p_entry->>e.key) ~ '^[[:space:]]+$')
  or p_entry->>'type' not in ('External proposal','Call / Conversation','Email, SMS or WhatsApp','Client Request','Objection / Reason','Follow-Up','Timeframe','Private Rep Note')
  or (p_entry->>'type'='External proposal') is distinct from (p_entry ? 'reference')
  or (p_entry ? 'reference' and (length(p_entry->>'reference') not between 1 and 160
    or p_entry->>'reference' ~ '[[:cntrl:]]|://|[?&=]' or p_entry->>'reference' ~ '^[[:space:]]|[[:space:]]$'))
  or (p_entry->>'type'<>'External proposal' and p_entry->>'text'='')
  or length(p_entry->>'text')>2000 or length(p_entry->>'next')>500
  or (p_entry->>'type'<>'Private Rep Note' and p_entry->>'next'='')
  or (p_entry->>'type'='Timeframe' and (length(p_entry->>'reason') not between 1 and 500
      or p_entry->>'date' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or to_char((p_entry->>'date')::date,'YYYY-MM-DD')<>p_entry->>'date'))
  or (p_entry->>'type'<>'Timeframe' and (p_entry->>'reason'<>'' or p_entry->>'date'<>''))
  then raise invalid_parameter_value;end if;
  select * into prior from sales_intake.staff_deal_activity where actor=a and request_id=p_request;
  if found then
   if prior.qualification<>qid or prior.revision-1<>p_before or prior.entry<>p_entry then raise insufficient_privilege;end if;
  else
   if locked or latest<>p_before then raise insufficient_privilege;end if;
   latest:=latest+1;
   insert into sales_intake.staff_deal_activity(qualification,revision,request_id,actor,provider_session,entry)
   values(qid,latest,p_request,a,sid,p_entry);
  end if;
 end if;
 select coalesce(jsonb_agg(jsonb_build_object('revision',revision,'at',recorded_at,'entry',entry) order by revision desc),'[]')
 into history from sales_intake.staff_deal_activity where qualification=qid and actor=a;
 if jsonb_array_length(history)<>latest or q is distinct from public.yello_staff_qualified_deal('read',p_lead,null,null)
 or auth.uid() is distinct from a or (auth.jwt()->>'session_id')::uuid is distinct from sid then raise insufficient_privilege;end if;
 return jsonb_build_object('lead',p_lead,'client',q->>'client','deal',p_deal,'revision',latest,'locked',locked,'history',history);
end $activity$;
revoke all on function public.yello_staff_deal_activity(text,text,integer,uuid,jsonb) from public,anon,authenticated,service_role;
commit;
