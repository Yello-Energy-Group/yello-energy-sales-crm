begin;
set local lock_timeout='3s';
set local search_path=pg_catalog,pg_temp;
do $pin$begin
 if current_user<>'postgres' or (select system_identifier::text from pg_control_system()) is distinct from '7707768362984748398'
 or (select count(*) from (values
 ('public.yello_allocation_workspace()','27525474d3e8400619b45c99f0649a1e6d2a4a5ca9fdd2b5c1cb20f1a7043585'),
 ('public.yello_allocator_identity()','aac189a998e72d3d2712e8eb9db2e072f20bfbb5895da0b57a656fb8ccd6f9e5'),
 ('public.yello_assign_lead(text,text,uuid,text,text)','af5e694722c7051d7423c540e78e0bbe9c3a6e96199fff7b3af6525d519294c5'),
 ('public.yello_sales_prototype_session()','0c1e9a351d16c1c8b3fc7e66d80920d7e24ccbb40ec8086bf4eaf0fc8bace36a'),
 ('public.yello_staff_begin_contract(text)','38c90a891a1fe4642de462a6ad4fb8e670f3e2bb2ef5e048fcf221cec4a7bf4f'),
 ('public.yello_staff_lead_form(uuid,jsonb,text)','dbb2de5566dbd2f828a9e5529e25396feb7d4ea2d82ed8ed0bef56e2b60ab511'),
 ('public.yello_staff_qualified_deal(text,text,text,uuid)','2ad2ea27ee38e47467f60acae03dfb395c8bab79d587d29c708e571db0b0794f') ) wanted(sig,pin)
 join pg_proc p on p.oid=to_regprocedure(sig) and p.proowner='postgres'::regrole
 and encode(sha256(convert_to(p.prosrc,'UTF8')),'hex')=pin)<>7
 then raise exception 'Unexpected Sales test baseline';end if;
end $pin$;
-- Keep the original membership constraint for rep-created profiles. A manager
-- creation instead requires an existing one-time allocation on this same lead.
alter table sales_intake.lead_profile
 add column allocation_ref text references yello_rep_private.first_allocations(lead_id) check(allocation_ref=lead_id),
 add column rep_creator uuid generated always as (case when allocation_ref is null then created_by end) stored references public.yello_rep_memberships(user_id),
 add constraint lead_profile_creator_user foreign key(created_by) references auth.users(id),
 drop constraint lead_profile_created_by_fkey;

create function sales_intake.staff_lead_owner(k text,creator uuid,recipient uuid)
returns boolean language sql stable security invoker set search_path=pg_catalog,pg_temp as $owner$
 select exists(select from sales_intake.lead_profile l
  join sales_intake.lead_created c on c.lead_id=l.lead_id and c.actor=l.created_by and c.at_time=l.created_at and c.source=l.original->>'leadSource'
  join sales_intake.staff_lead_origin o on o.lead_id=l.lead_id and o.actor=recipient and o.number=l.number and o.request_id=l.request_id
  join public.yello_rep_leads r on r.lead_id=l.lead_id and r.assigned_rep_id=recipient
  left join yello_rep_private.first_allocations f on f.lead_id=l.lead_id
  where l.lead_id=k and l.created_by=creator and recipient=auth.uid() and (
   (creator=recipient and l.allocation_ref is null and f.lead_id is null)
   or (creator<>recipient and l.allocation_ref=k and f.recipient_id=recipient and f.manager_id=creator)))
$owner$;
revoke all on function sales_intake.staff_lead_owner(text,uuid,uuid) from public,anon,authenticated,service_role;

create function public.yello_staff_allocate(p_request uuid,p_form jsonb,p_rep uuid,p_note text)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $allocate$
declare
 who jsonb:=public.yello_sales_prototype_session();
 a uuid:=auth.uid(); sid uuid:=(auth.jwt()->>'session_id')::uuid;
 profile sales_intake.lead_profile%rowtype; policy sales_intake.staff_numbering%rowtype;
 seq bigint; suffix text; cutoff timestamptz; roster jsonb;
 keys constant text[]:=array['leadType','siteType','systemType','appointmentType','appointmentTimeDate','leadNotes','clientName','companyName','businessName','industry','position','abn','location','suburb','postcode','contact1','contact2','email1','email2','leadSource'];
begin
 if a is null or sid is null or auth.jwt()->>'role' is distinct from 'authenticated'
   or who->>'actor' is distinct from a::text or who->>'session_id' is distinct from sid::text
   or public.yello_allocator_identity() is null
 then raise insufficient_privilege;end if;
 perform 1 from yello_rep_private.allocator_grants where user_id=a for share;
 if not found or not yello_rep_private.has_unexpired_allocation_session()
 then raise insufficient_privilege;end if;
 select least(h.not_after,to_timestamp((who->>'expires_at')::bigint)) into strict cutoff
 from auth.users u join auth.sessions h on h.user_id=u.id and h.id=sid
 where u.id=a and u.deleted_at is null and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=clock_timestamp());
 if cutoff is null or cutoff<=clock_timestamp() then raise insufficient_privilege;end if;
 if p_request is null and p_form is null and p_rep is null and p_note is null then
  select coalesce(jsonb_agg(jsonb_build_object('id',m.user_id,'name',m.display_name) order by m.display_name,m.user_id),'[]'::jsonb)
  into roster from public.yello_rep_memberships m
  join sales_intake.staff_lead_scope t on t.actor=m.user_id
  join auth.users u on u.id=m.user_id
  where m.active and m.user_id<>a and t.revoked_at is null and t.starts_at<=clock_timestamp() and t.ends_at>clock_timestamp()
   and u.deleted_at is null and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=clock_timestamp())
   and not exists(select from sales_intake.lead_form_trial where actor=m.user_id)
   and not exists(select from sales_intake.qa_monday_preflight where qa_actor=m.user_id);
  if cutoff<=clock_timestamp() then raise insufficient_privilege;end if;
  return jsonb_build_object('reps',roster,'until',floor(1000*extract(epoch from cutoff))::bigint);
 end if;
 if p_rep is null or p_rep=a or p_note is null or length(btrim(p_note)) not between 1 and 500 or p_note<>btrim(p_note)
 then raise invalid_parameter_value;end if;
 if p_request is null or p_form is null or jsonb_typeof(p_form)<>'object'
    or octet_length(p_form::text)>32768 or not (p_form ?& keys) or p_form-keys<>'{}'::jsonb
    or exists(select from jsonb_each(p_form) f where jsonb_typeof(f.value)<>'string')
    or (p_form->>'clientName') !~ '[^[:space:]]' or (p_form->>'leadNotes') !~ '[^[:space:]]'
    or length(regexp_replace(p_form->>'contact1','[^0-9]','','g'))<8
    or (p_form->>'contact2'<>'' and length(regexp_replace(p_form->>'contact2','[^0-9]','','g'))<8)
    or exists(select from unnest(array[p_form->>'email1',p_form->>'email2']) v
       where v<>'' and v !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$')
    or p_form->>'appointmentTimeDate'<>''
    or p_form->>'leadType' not in ('New Site','Existing PV','ADD PV','New Construction','Not Given')
    or p_form->>'siteType' not in ('Residential','Commercial')
    or p_form->>'systemType' not in ('PV System','PV + Battery System','PV + Battery + EV','PV + Cabinet Storage','Battery System','Battery + EV System','Cabinet Storage','Cabinet + PV System','Cabinet + PV + EV','EV Charger')
    or p_form->>'appointmentType' not in ('Phone Consulation','Site Consulatation','Both Phone + Visit','Not Given')
    or p_form->>'leadSource' not in ('Internet - Solar Choice','Internet - Energy Smart','Yello - Internal','Yello - Referral','Yello - Self Generated','Advert - Newspaper','Advert - SEO','Advert - Meta Ad','Call Centre - 1','Call Centre - 2')
   then raise invalid_parameter_value; end if;
   
 perform pg_advisory_xact_lock(hashtextextended(p_request::text,0));
 select least(cutoff,t.ends_at) into cutoff from public.yello_rep_memberships m
 join sales_intake.staff_lead_scope t on t.actor=m.user_id join auth.users u on u.id=m.user_id
 where m.user_id=p_rep and m.active and t.revoked_at is null and t.starts_at<=clock_timestamp() and t.ends_at>clock_timestamp()
 and u.deleted_at is null and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=clock_timestamp())
 and not exists(select from sales_intake.lead_form_trial where actor=p_rep)
 and not exists(select from sales_intake.qa_monday_preflight where qa_actor=p_rep) for share of m,t;
 if not found or cutoff<=clock_timestamp() then raise insufficient_privilege;end if;
 select * into profile from sales_intake.lead_profile where request_id=p_request;
 if not found then
   select * into strict policy from sales_intake.staff_numbering for update;
     select coalesce(max(number)+1,policy.first_number) into seq from sales_intake.staff_lead_origin;
     if seq between 9000000 and 9000999 then seq:=9001000;end if;
     if seq not between policy.first_number and policy.last_number then raise exception 'Numbering unavailable';end if;
     suffix:=lpad(seq::text,greatest(6,length(seq::text)),'0');
     if sales_intake.staff_number_conflict(seq,seq,null)
     then raise exception 'Number conflict'; end if;
     
   insert into public.yello_rep_leads(lead_id,assigned_rep_id,client_display_name,lead_status,next_action)
    values('PL-'||suffix,null,btrim(p_form->>'clientName'),'New Lead',p_note);
   if public.yello_assign_lead('PL-'||suffix,'New Lead',p_rep,p_note,null) is distinct from 'assigned'
   then raise insufficient_privilege;end if;
   insert into sales_intake.lead_profile(lead_id,client_id,number,created_by,request_id,original,allocation_ref)
    values('PL-'||suffix,'CID-'||suffix,seq,a,p_request,p_form,'PL-'||suffix) returning * into profile;
   insert into sales_intake.staff_lead_origin values(profile.lead_id,p_rep,p_request,seq);
   insert into sales_intake.lead_created values(profile.lead_id,a,profile.created_at,p_form->>'leadSource');
 end if;
 if profile.created_by<>a or profile.original<>p_form or profile.allocation_ref is distinct from profile.lead_id
 then raise insufficient_privilege;end if;
 perform 1 from yello_rep_private.first_allocations f join public.yello_rep_leads r using(lead_id)
 join sales_intake.staff_lead_origin o using(lead_id)
 where f.lead_id=profile.lead_id and f.manager_id=a and f.recipient_id=p_rep and f.handover_note=p_note
   and r.assigned_rep_id=p_rep and o.actor=p_rep and o.request_id=p_request and o.number=profile.number for share of r;
 if not found or cutoff<=clock_timestamp() or public.yello_allocator_identity() is null
   or not yello_rep_private.has_unexpired_allocation_session()
 then raise insufficient_privilege;end if;
 return jsonb_build_object('lead',profile.lead_id,'client',profile.client_id,'recipient',p_rep,'request',p_request);
end $allocate$;
revoke all on function public.yello_staff_allocate(uuid,jsonb,uuid,text) from public,anon,authenticated,service_role;


create or replace function public.yello_staff_lead_form(p_request uuid,p_form jsonb,p_lead text)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
 who jsonb:=public.yello_sales_prototype_session();
 a uuid:=(who->>'actor')::uuid; sid uuid:=(who->>'session_id')::uuid;
 profile sales_intake.lead_profile%rowtype;
 policy sales_intake.staff_numbering; seq bigint; suffix text; cutoff timestamptz;
 listed jsonb;
 keys constant text[]:=array['leadType','siteType','systemType','appointmentType','appointmentTimeDate','leadNotes','clientName','companyName','businessName','industry','position','abn','location','suburb','postcode','contact1','contact2','email1','email2','leadSource'];
begin
 if a is null or sid is null or a is distinct from auth.uid()
    or auth.jwt()->>'role' is distinct from 'authenticated'
    or sid is distinct from (auth.jwt()->>'session_id')::uuid then
   raise insufficient_privilege; end if;
 select least(t.ends_at,h.not_after) into cutoff
 from public.yello_rep_memberships m join auth.users u on u.id=m.user_id
 join sales_intake.staff_lead_scope t on t.actor=m.user_id
 join auth.sessions h on h.user_id=u.id
 where m.user_id=a and m.active and h.id=sid and u.deleted_at is null
 and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=clock_timestamp())
 and t.starts_at<=clock_timestamp() and t.ends_at>clock_timestamp() and t.revoked_at is null
 and (h.not_after is null or h.not_after>clock_timestamp()) for share of m,t;
 if not found or exists(select from sales_intake.lead_form_trial where actor=a)
   or exists(select from sales_intake.qa_monday_preflight where qa_actor=a)
   or not exists(select from sales_intake.staff_numbering)
 then raise insufficient_privilege; end if;
 if p_request is null and p_form is null and p_lead is null then
   if cutoff<=clock_timestamp()
      or not coalesce((who->>'expires_at')::bigint>extract(epoch from clock_timestamp()),false)
   then raise insufficient_privilege; end if;
   return jsonb_build_object('until',floor(1000*least(extract(epoch from cutoff),(who->>'expires_at')::bigint))::bigint);
 elsif p_request is null and p_form='{"list":true}'::jsonb and p_lead is null then
   select coalesce(jsonb_agg(jsonb_build_object('lead',l.lead_id,'created',l.created_at,
     'name',l.client_display_name) order by l.created_at desc,l.lead_id),'[]'::jsonb)
   into listed from (
     select f.lead_id,f.created_at,r.client_display_name
     from sales_intake.lead_profile f join public.yello_rep_leads r using(lead_id)
     join sales_intake.staff_lead_origin g on g.actor=a and g.lead_id=f.lead_id
       and g.request_id=f.request_id and g.number=f.number
     where sales_intake.staff_lead_owner(f.lead_id,f.created_by,a) and r.assigned_rep_id=a
     order by f.lead_id for share of r
   ) l;
   -- Reuse the existing all-null staff check after acquiring assignment locks.
   perform public.yello_staff_lead_form(null::uuid,null::jsonb,null::text);
   if cutoff<=clock_timestamp() then raise insufficient_privilege; end if;
   return listed;
 elsif p_request is null and p_form is null and p_lead is not null then
   select * into profile from sales_intake.lead_profile where lead_id=p_lead and sales_intake.staff_lead_owner(lead_id,created_by,a);
 else
   if p_request is null or p_lead is not null or p_form is null or jsonb_typeof(p_form)<>'object'
    or octet_length(p_form::text)>32768 or not (p_form ?& keys) or p_form-keys<>'{}'::jsonb
    or exists(select from jsonb_each(p_form) f where jsonb_typeof(f.value)<>'string')
    or (p_form->>'clientName') !~ '[^[:space:]]' or (p_form->>'leadNotes') !~ '[^[:space:]]'
    or length(regexp_replace(p_form->>'contact1','[^0-9]','','g'))<8
    or (p_form->>'contact2'<>'' and length(regexp_replace(p_form->>'contact2','[^0-9]','','g'))<8)
    or exists(select from unnest(array[p_form->>'email1',p_form->>'email2']) v
       where v<>'' and v !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$')
    or p_form->>'appointmentTimeDate'<>''
    or p_form->>'leadType' not in ('New Site','Existing PV','ADD PV','New Construction','Not Given')
    or p_form->>'siteType' not in ('Residential','Commercial')
    or p_form->>'systemType' not in ('PV System','PV + Battery System','PV + Battery + EV','PV + Cabinet Storage','Battery System','Battery + EV System','Cabinet Storage','Cabinet + PV System','Cabinet + PV + EV','EV Charger')
    or p_form->>'appointmentType' not in ('Phone Consulation','Site Consulatation','Both Phone + Visit','Not Given')
    or p_form->>'leadSource' not in ('Yello - Referral','Yello - Self Generated')
   then raise invalid_parameter_value; end if;
   perform pg_advisory_xact_lock(hashtextextended(p_request::text,0));
   select * into profile from sales_intake.lead_profile where request_id=p_request;
   if found then
     if profile.created_by<>a or profile.original<>p_form then raise insufficient_privilege; end if;
   else
     -- Serialize allocation on the private policy row. A rolled back lead consumes no number.
     -- The unique constraints also protect transactions using an earlier snapshot.
     select * into strict policy from sales_intake.staff_numbering for update;
     select coalesce(max(number)+1,policy.first_number) into seq from sales_intake.staff_lead_origin;
     if seq between 9000000 and 9000999 then seq:=9001000;end if;
     if seq not between policy.first_number and policy.last_number then raise exception 'Numbering unavailable';end if;
     suffix:=lpad(seq::text,greatest(6,length(seq::text)),'0');
     if sales_intake.staff_number_conflict(seq,seq,null)
     then raise exception 'Number conflict'; end if;
     insert into public.yello_rep_leads(lead_id,assigned_rep_id,client_display_name,lead_status,next_action)
     values('PL-'||suffix,a,btrim(p_form->>'clientName'),'New Lead','Contact the client');
     insert into sales_intake.lead_profile(lead_id,client_id,number,created_by,request_id,original)
     values('PL-'||suffix,'CID-'||suffix,seq,a,p_request,p_form) returning * into profile;
     insert into sales_intake.staff_lead_origin values(profile.lead_id,a,p_request,seq);
     insert into sales_intake.lead_created values(profile.lead_id,a,profile.created_at,p_form->>'leadSource');
   end if;
 end if;
 perform 1 from public.yello_rep_leads where lead_id=profile.lead_id and assigned_rep_id=a for share;
 if not found or cutoff<=clock_timestamp() or not exists(
    select from sales_intake.staff_lead_origin g where g.lead_id=profile.lead_id and g.actor=a
      and g.request_id=profile.request_id and g.number=profile.number)
    or exists(select from sales_intake.qa_monday_preflight p where p.lead_id=profile.lead_id or p.client_id=profile.client_id)
    or not exists (
    select from auth.sessions h join auth.users u on u.id=h.user_id
    where h.id=sid and h.user_id=a and u.deleted_at is null and u.email_confirmed_at is not null
    and (u.banned_until is null or u.banned_until<=clock_timestamp())
    and (h.not_after is null or h.not_after>clock_timestamp()))
    or not coalesce((who->>'expires_at')::bigint>extract(epoch from clock_timestamp()),false)
 then raise insufficient_privilege; end if;
 return jsonb_build_object('lead',profile.lead_id,'client',profile.client_id,'created',profile.created_at)
  || case when p_request is null then jsonb_build_object('form',profile.original) else '{}'::jsonb end
  || case when p_request is null and profile.allocation_ref is not null then jsonb_build_object('handover',
    (select f.handover_note from yello_rep_private.first_allocations f where f.lead_id=profile.lead_id and f.recipient_id=a and f.manager_id=profile.created_by)) else '{}'::jsonb end;
end $$;
create or replace function public.yello_staff_qualified_deal(p_action text,p_lead text,p_previous text,p_request uuid)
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
  and l.lead_id=p_lead and sales_intake.staff_lead_owner(l.lead_id,l.created_by,a) and c.actor=l.created_by and r.assigned_rep_id=a
  and c.at_time=l.created_at and c.source=l.original->>'leadSource'
  and ((l.created_by=a and c.source in ('Yello - Self Generated','Yello - Referral')) or (l.created_by<>a and c.source in ('Internet - Solar Choice','Internet - Energy Smart','Yello - Internal','Yello - Referral','Yello - Self Generated','Advert - Newspaper','Advert - SEO','Advert - Meta Ad','Call Centre - 1','Call Centre - 2')))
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
commit;
