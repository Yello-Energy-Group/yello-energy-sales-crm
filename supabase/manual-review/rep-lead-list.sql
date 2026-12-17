-- Isolated QA review only. Preserve the installed function's ACL.
begin;
do $$begin if to_regprocedure('public.yello_rep_lead_form(uuid,jsonb,text)') is null then raise exception 'Install existing lead form first'; end if;end$$;
create or replace function public.yello_rep_lead_form(p_request uuid,p_form jsonb,p_lead text)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
 who jsonb:=public.yello_sales_prototype_session();
 a uuid:=(who->>'actor')::uuid; sid uuid:=(who->>'session_id')::uuid;
 profile sales_intake.lead_profile%rowtype;
 seq bigint; suffix text; cutoff timestamptz;
 listed jsonb;
 keys constant text[]:=array['leadType','siteType','systemType','appointmentType','appointmentTimeDate','leadNotes','clientName','companyName','businessName','industry','position','abn','location','suburb','postcode','contact1','contact2','email1','email2','leadSource'];
begin
 if a is null or sid is null or a is distinct from auth.uid()
    or auth.jwt()->>'role' is distinct from 'authenticated'
    or sid is distinct from (auth.jwt()->>'session_id')::uuid then
   raise insufficient_privilege; end if;
 select least(t.ends_at,h.not_after) into cutoff
 from public.yello_rep_memberships m join auth.users u on u.id=m.user_id
 join sales_intake.lead_form_trial t on t.actor=m.user_id
 join auth.sessions h on h.user_id=u.id
 where m.user_id=a and m.active and h.id=sid and u.deleted_at is null
 and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=clock_timestamp())
 and t.starts_at<=clock_timestamp() and t.ends_at>clock_timestamp() and t.revoked_at is null
 and (h.not_after is null or h.not_after>clock_timestamp()) for share of m,t;
 if not found then raise insufficient_privilege; end if;
 if p_request is null and p_form is null and p_lead is null then
   if not (select is_called from sales_intake.lead_number) or cutoff<=clock_timestamp()
      or not coalesce((who->>'expires_at')::bigint>extract(epoch from clock_timestamp()),false)
   then raise insufficient_privilege; end if;
   return jsonb_build_object('until',floor(1000*least(extract(epoch from cutoff),(who->>'expires_at')::bigint))::bigint);
 elsif p_request is null and p_form='{"list":true}'::jsonb and p_lead is null then
   select coalesce(jsonb_agg(jsonb_build_object('lead',l.lead_id,'created',l.created_at,
     'name',l.client_display_name) order by l.created_at desc,l.lead_id),'[]'::jsonb)
   into listed from (
     select f.lead_id,f.created_at,r.client_display_name
     from sales_intake.lead_profile f join public.yello_rep_leads r using(lead_id)
     where f.created_by=a and r.assigned_rep_id=a
     order by f.lead_id for share of r
   ) l;
   -- Reuse the existing all-null trial check after acquiring assignment locks.
   perform public.yello_rep_lead_form(null::uuid,null::jsonb,null::text);
   if cutoff<=clock_timestamp() then raise insufficient_privilege; end if;
   return listed;
 elsif p_request is null and p_form is null and p_lead is not null then
   select * into profile from sales_intake.lead_profile where lead_id=p_lead and created_by=a;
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
     -- No allocation until an operator has reserved the shared range above existing IDs.
     if not (select is_called from sales_intake.lead_number) then raise exception 'Numbering unavailable'; end if;
     seq:=nextval('sales_intake.lead_number');
     suffix:=lpad(seq::text,greatest(6,length(seq::text)),'0');
     if exists(select from public.yello_rep_leads where lead_id ~ ('^(PL|NL|AL|DEAL|DC)-0*'||seq||'$'))
       or exists(select from sales_intake.sale where client_id ~ ('^CID-0*'||seq||'$')
        or sale_id ~ ('^YEG-0*'||seq||'$') or lead_id ~ ('^(PL|NL|AL|DEAL|DC)-0*'||seq||'$'))
     then raise exception 'Number conflict'; end if;
     insert into public.yello_rep_leads(lead_id,assigned_rep_id,client_display_name,lead_status,next_action)
     values('PL-'||suffix,a,btrim(p_form->>'clientName'),'New Lead','Contact the client');
     insert into sales_intake.lead_profile(lead_id,client_id,number,created_by,request_id,original)
     values('PL-'||suffix,'CID-'||suffix,seq,a,p_request,p_form) returning * into profile;
     insert into sales_intake.lead_created values(profile.lead_id,a,profile.created_at,p_form->>'leadSource');
   end if;
 end if;
 perform 1 from public.yello_rep_leads where lead_id=profile.lead_id and assigned_rep_id=a for share;
 if not found or cutoff<=clock_timestamp() or not exists (
    select from auth.sessions h join auth.users u on u.id=h.user_id
    where h.id=sid and h.user_id=a and u.deleted_at is null and u.email_confirmed_at is not null
    and (u.banned_until is null or u.banned_until<=clock_timestamp())
    and (h.not_after is null or h.not_after>clock_timestamp()))
    or not coalesce((who->>'expires_at')::bigint>extract(epoch from clock_timestamp()),false)
 then raise insufficient_privilege; end if;
 return jsonb_build_object('lead',profile.lead_id,'client',profile.client_id,'created',profile.created_at)
  || case when p_request is null then jsonb_build_object('form',profile.original) else '{}'::jsonb end;
end $$;
commit;
