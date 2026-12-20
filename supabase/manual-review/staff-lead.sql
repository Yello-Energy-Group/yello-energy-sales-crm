-- Protected test candidate only. No numbering decision, activation, assignment or grant.
begin;
set local lock_timeout='2s';
set local search_path=pg_catalog,pg_temp;
do $guard$begin
 if current_user<>'postgres' or (select system_identifier::text from pg_control_system()) is distinct from '7707768362984748398'
 or to_regprocedure('public.yello_sales_prototype_session()') is null
 or to_regprocedure('sales_intake.immutable()') is null
 then raise exception 'Unexpected intake baseline';end if;
end$guard$;

-- One verified cutover manifest covers every lifecycle prefix and external allocation.
-- The issuer stays closed until the range has been checked against both CRMs.
create table sales_intake.staff_numbering(
 singleton boolean primary key default true check(singleton),
 verified_high bigint not null check(verified_high>=0),
 first_number bigint not null check(first_number>verified_high),
 last_number bigint not null check(last_number between first_number and 9007199254740991),
 reconciliation_sha256 text not null check(reconciliation_sha256 ~ '^[a-f0-9]{64}$')
);
create table sales_intake.staff_lead_scope(
 actor uuid primary key references public.yello_rep_memberships(user_id),
 starts_at timestamptz not null, ends_at timestamptz not null,
 revoked_at timestamptz,
 check(isfinite(starts_at) and isfinite(ends_at) and ends_at>starts_at)
);
create table sales_intake.staff_lead_origin(
 lead_id text primary key references sales_intake.lead_profile(lead_id),
 actor uuid not null references public.yello_rep_memberships(user_id),
 request_id uuid not null unique references sales_intake.lead_profile(request_id),
 number bigint unique not null check(number between 1 and 9007199254740991 and number not between 9000000 and 9000999),
 check(lead_id='PL-'||lpad(number::text,greatest(6,length(number::text)),'0'))
);
alter table sales_intake.staff_numbering enable row level security;
alter table sales_intake.staff_lead_scope enable row level security;
alter table sales_intake.staff_lead_origin enable row level security;
revoke all on sales_intake.staff_numbering,sales_intake.staff_lead_scope,sales_intake.staff_lead_origin
 from public,anon,authenticated,service_role;
create trigger keep_staff_numbering before update or delete on sales_intake.staff_numbering
 for each row execute function sales_intake.immutable();
create trigger keep_staff_origin before update or delete on sales_intake.staff_lead_origin
 for each row execute function sales_intake.immutable();

-- Recognised IDs determine the high water mark. Also reject a range hit
-- anywhere in a legacy reference, even when its prefix or padding differs.
create function sales_intake.staff_number_conflict(lo bigint,hi bigint,verified bigint)
returns boolean language sql stable security invoker set search_path=pg_catalog,pg_temp as $check$
 select exists(
   with identifiers(id) as (
     select lead_id from public.yello_rep_leads
     union all select lead_id from sales_intake.lead_profile
     union all select client_id from sales_intake.lead_profile
     union all select number::text from sales_intake.lead_profile
     union all select lead_id from sales_intake.sale
     union all select client_id from sales_intake.sale
     union all select sale_id from sales_intake.sale
     union all select client_id from wm_endpoint.root
     union all select sale_id from wm_endpoint.root
   ), numbers as (
     select upper(btrim(id)) ~ '^(PL|NL|AL|DEAL|DC|CID|YEG)-[0-9]+$' canonical,
            digits[1]::numeric n
     from identifiers cross join lateral regexp_matches(id,'[0-9]+','g') as r(digits)
   )
   select from numbers where n between lo and hi
     or (canonical and n not between 9000000 and 9000999 and n>verified)
 );
$check$;
revoke all on function sales_intake.staff_number_conflict(bigint,bigint,bigint) from public,anon,authenticated,service_role;

-- Run with intake paused. The external reconciliation remains mandatory.
create function sales_intake.check_staff_numbering() returns trigger
language plpgsql security invoker set search_path=pg_catalog,pg_temp as $range$
begin
 if sales_intake.staff_number_conflict(new.first_number,new.last_number,new.verified_high)
 then raise exception 'Unreconciled staff numbering';end if;
 return new;
end$range$;
revoke all on function sales_intake.check_staff_numbering() from public,anon,authenticated,service_role;
create trigger check_staff_numbering before insert on sales_intake.staff_numbering
 for each row execute function sales_intake.check_staff_numbering();

create function public.yello_staff_lead_form(p_request uuid,p_form jsonb,p_lead text)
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
     where f.created_by=a and r.assigned_rep_id=a
     order by f.lead_id for share of r
   ) l;
   -- Reuse the existing all-null staff check after acquiring assignment locks.
   perform public.yello_staff_lead_form(null::uuid,null::jsonb,null::text);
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
  || case when p_request is null then jsonb_build_object('form',profile.original) else '{}'::jsonb end;
end $$;
revoke all on function public.yello_staff_lead_form(uuid,jsonb,text) from public,anon,authenticated,service_role;
do $verify$begin
 if not exists(select from pg_proc p where p.oid='public.yello_staff_lead_form(uuid,jsonb,text)'::regprocedure
   and p.proowner='postgres'::regrole and p.prosecdef and p.proconfig=array['search_path=pg_catalog, pg_temp']
   and p.proacl is not null and not exists(select from aclexplode(p.proacl) a where a.grantee<>p.proowner))
 or (select count(*) from pg_class where oid in ('sales_intake.staff_numbering'::regclass,
    'sales_intake.staff_lead_scope'::regclass,'sales_intake.staff_lead_origin'::regclass)
   and relrowsecurity and relacl is not null and not exists(select from aclexplode(relacl) a where a.grantee<>relowner))<>3
 then raise exception 'Unexpected staff intake privileges';end if;
end$verify$;
commit;
