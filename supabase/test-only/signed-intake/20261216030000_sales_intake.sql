begin;
set local lock_timeout='2s'; set local statement_timeout='12s';set local search_path=pg_catalog,pg_temp;
do $$begin
if current_user<>'postgres' or (select system_identifier::text from pg_control_system()) is distinct from '7707768362984748398' or (select md5(replace(prosrc,chr(13),'')) from pg_proc where oid='wm_endpoint.ingest(uuid,text,text,uuid,integer,uuid,integer,jsonb)'::regprocedure) is distinct from 'bee9e89f41f19d4740976ee1f067b433' or (select md5(replace(prosrc,chr(13),'')) from pg_proc where oid='public.yello_sales_prototype_session()'::regprocedure) is distinct from 'afb3d3c30e3a5362f1cf968ba0a22297' then raise exception 'Wrong target or version';end if;end $$;
create schema sales_intake;
revoke all on schema sales_intake from public,anon,authenticated,service_role;
create table sales_intake.sale(sale_id text primary key check(btrim(sale_id)<>''),client_id text not null check(btrim(client_id)<>''),lead_id text not null references public.yello_rep_leads(lead_id),root_id uuid not null unique default gen_random_uuid());
create table sales_intake.signed_submission(
 id uuid primary key, sale_id text not null references sales_intake.sale,revision int not null check(revision>0),unique(sale_id,revision),
 rep uuid not null references public.yello_rep_memberships(user_id),signature_ref text not null unique check(btrim(signature_ref)<>''), signed_at timestamptz not null,contract_sha256 text not null check(contract_sha256 ~ '^[a-f0-9]{64}$'),
 review_ref text not null unique check(btrim(review_ref)<>''), snapshot jsonb not null, missing_documents text[] not null,missing_checks text[] not null,nmi_issues text[] not null,finance_issues text[] not null,
 recorded_at timestamptz not null default clock_timestamp(),check(signed_at<=recorded_at),
 check(jsonb_typeof(snapshot)='object' and snapshot ?& array['kind','outstanding'] and jsonb_typeof(snapshot->'outstanding')='array' and snapshot->'outstanding'=to_jsonb(missing_documents||missing_checks||nmi_issues||finance_issues)),
 check((snapshot->>'kind') is not distinct from case when snapshot->'outstanding'='[]'::jsonb then 'Approved Submission' else 'Management Approval Submission' end));
create table sales_intake.declaration(submission uuid primary key references sales_intake.signed_submission,actor uuid not null,session_id uuid not null,declared_at timestamptz not null default clock_timestamp());
create table sales_intake.management_scope(submission uuid not null references sales_intake.signed_submission,actor uuid not null references auth.users(id),authority_ref text not null check(btrim(authority_ref)<>''),expires_at timestamptz not null,revoked_at timestamptz,primary key(submission,actor));
create table sales_intake.decision(submission uuid primary key references sales_intake.declaration,actor uuid not null,session_id uuid not null,action text not null check(action in ('approve','return')),decided_at timestamptz not null default clock_timestamp(),foreign key(submission,actor) references sales_intake.management_scope);
create table sales_intake.receipt(submission uuid primary key references sales_intake.declaration,event_id uuid not null unique references wm_endpoint.signed_order(event_id),receipt_id uuid not null unique default gen_random_uuid(),received_at timestamptz not null default clock_timestamp());
create function sales_intake.immutable() returns trigger language plpgsql set search_path='' as $$begin raise exception 'Immutable Sales history';end$$;
do $$declare t text;begin foreach t in array array['sale','signed_submission','declaration','management_scope','decision','receipt'] loop
if t<>'management_scope' then execute format('create trigger keep_history before update or delete on sales_intake.%I for each row execute function sales_intake.immutable()',t);end if;
end loop;end$$;
alter table sales_intake.sale enable row level security;
alter table sales_intake.signed_submission enable row level security;
alter table sales_intake.declaration enable row level security;
alter table sales_intake.management_scope enable row level security;
alter table sales_intake.decision enable row level security;
alter table sales_intake.receipt enable row level security;
create function sales_intake.record_action(p_id uuid,p_action text) returns uuid language plpgsql security invoker set search_path='' as $$
declare s sales_intake.signed_submission; r sales_intake.sale; a uuid; sid uuid; identity_doc jsonb; direct boolean; previous sales_intake.decision; receipt uuid; ev uuid;
begin
 if p_action is null or p_action not in ('declare','approve','return') then raise insufficient_privilege;end if;
 select * into strict s from sales_intake.signed_submission where id=p_id;
 select * into strict r from sales_intake.sale where sale_id=s.sale_id for update;
 if exists(select from sales_intake.signed_submission where sale_id=s.sale_id and revision>s.revision) or exists(select from unnest(s.missing_documents||s.missing_checks||s.nmi_issues||s.finance_issues) x where x is null or btrim(x)='') then raise insufficient_privilege;end if;
 identity_doc:=public.yello_sales_prototype_session(); a:=(identity_doc->>'actor')::uuid; sid:=(identity_doc->>'session_id')::uuid;
 if a is null or sid is null or a is distinct from auth.uid() or auth.jwt()->>'role' is distinct from 'authenticated' or (identity_doc->>'expires_at')::bigint is null or (identity_doc->>'expires_at')::bigint<=extract(epoch from clock_timestamp()) then raise insufficient_privilege;end if;
 perform from auth.users u join auth.sessions h on h.user_id=u.id where u.id=a and h.id=sid and u.deleted_at is null and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=clock_timestamp()) and (h.not_after is null or h.not_after>clock_timestamp());
 if not found then raise insufficient_privilege;end if;
 perform from public.yello_rep_leads l join public.yello_rep_memberships m on m.user_id=l.assigned_rep_id and m.active where l.lead_id=r.lead_id and m.user_id=s.rep for share of l,m;
 if not found then raise insufficient_privilege;end if;
 direct:=s.snapshot->'outstanding'='[]'::jsonb;
 if p_action='declare' then
  if a<>s.rep then raise insufficient_privilege;end if;
  insert into sales_intake.declaration(submission,actor,session_id) values(p_id,a,sid) on conflict do nothing;
 else
  if direct or a=s.rep or not exists(select from sales_intake.declaration where submission=p_id and actor=s.rep) then raise insufficient_privilege;end if;
  perform from sales_intake.management_scope where submission=p_id and actor=a and revoked_at is null and expires_at>clock_timestamp() for share;
  if not found then raise insufficient_privilege;end if;
  insert into sales_intake.decision(submission,actor,session_id,action) values(p_id,a,sid,p_action) on conflict do nothing;
  select * into strict previous from sales_intake.decision where submission=p_id;
  if previous.actor<>a or previous.action<>p_action then raise insufficient_privilege;end if;
 end if;
 select q.receipt_id into receipt from sales_intake.receipt q join wm_endpoint.signed_order w on w.event_id=q.event_id join wm_endpoint.root t on t.id=w.root_id where q.submission=p_id and t.sale_id=r.sale_id and t.client_id=r.client_id and t.id=r.root_id and w.source_id=p_id and w.source_version=s.revision and w.order_version=1 and w.snapshot=s.snapshot and not exists(select from wm_endpoint.signed_order n where n.root_id=t.id and (n.source_version,n.order_version)>(w.source_version,w.order_version));
 if found then return receipt;end if;
 if not direct and p_action<>'approve' then return null;end if;
 if exists(select from wm_endpoint.root where id=r.root_id or sale_id=r.sale_id) then raise exception 'Existing order requires crossover';end if;
 ev:=gen_random_uuid();
 perform wm_endpoint.ingest(r.root_id,r.sale_id,r.client_id,p_id,s.revision,ev,1,s.snapshot);
 insert into sales_intake.receipt(submission,event_id) values(p_id,ev) returning receipt_id into receipt;
 return receipt;
end$$;
revoke all on all functions in schema sales_intake from public,anon,authenticated,service_role;
revoke all on all tables in schema sales_intake from public,anon,authenticated,service_role;
do $$begin if exists(select from pg_class where relnamespace='sales_intake'::regnamespace and relkind='r' and not relrowsecurity) or exists(select from pg_roles where rolname in ('anon','authenticated','service_role','wm_preview_app') and (has_schema_privilege(oid,'sales_intake','usage') or has_function_privilege(oid,'sales_intake.record_action(uuid,text)','execute'))) then raise exception 'Unexpected access';end if; end $$;
commit;
