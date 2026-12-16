begin;
set local lock_timeout='2s';
set local search_path=pg_catalog,pg_temp;
do $$begin
 if current_user<>'postgres' or (select system_identifier::text from pg_control_system()) is distinct from '7707768362984748398'
 or (select md5(replace(prosrc,chr(13),'')) from pg_proc where oid='sales_intake.record_action(uuid,text)'::regprocedure) is distinct from 'e766a47fa8e21c2643087a834c010f41'
 or (select md5(regexp_replace(prosrc,'[[:space:]]','','g')) from pg_proc where oid='public.yello_signed_intake(text,text,text,uuid)'::regprocedure) is distinct from '185e23c2c6bca9ef7667dc023f15f796'
 then raise exception 'Unexpected target';end if;end$$;
lock table sales_intake.sale,sales_intake.signed_submission in access exclusive mode;
do $$begin if exists(select from sales_intake.sale) then raise exception 'Requires empty intake';end if;end$$;
alter table sales_intake.sale drop constraint sale_lead_id_fkey,add check(btrim(lead_id)<>'');
alter table sales_intake.signed_submission drop constraint signed_submission_rep_fkey,add foreign key(rep) references auth.users(id);
create table sales_intake.assignment(
 sale_id text not null references sales_intake.sale, actor uuid not null references auth.users(id),
 authority_ref text not null unique check(btrim(authority_ref)<>''),starts timestamptz not null,
 expires timestamptz not null check(expires>starts),revoked timestamptz,primary key(sale_id,actor,starts));
create unique index one_open_sales_assignment on sales_intake.assignment(sale_id) where revoked is null;
alter table sales_intake.assignment enable row level security;
revoke all on sales_intake.assignment from public,anon,authenticated,service_role;
do $patch$
declare f text;
begin
 select pg_get_functiondef('sales_intake.record_action(uuid,text)'::regprocedure) into f;
 execute replace(f,'perform from public.yello_rep_leads l join public.yello_rep_memberships m on m.user_id=l.assigned_rep_id and m.active where l.lead_id=r.lead_id and m.user_id=s.rep for share of l,m;',
 'perform from sales_intake.assignment g where g.sale_id=s.sale_id and g.actor=s.rep and g.starts<=clock_timestamp() and g.expires>clock_timestamp() and g.revoked is null for share;');
 select replace(pg_get_functiondef('public.yello_signed_intake(text,text,text,uuid)'::regprocedure),chr(13),'') into f;
 execute replace(f,'join public.yello_rep_leads l on l.lead_id=r.lead_id and l.assigned_rep_id=s.rep'||chr(10)||' join public.yello_rep_memberships m on m.user_id=s.rep and m.active',
 'join sales_intake.assignment b on b.sale_id=s.sale_id and b.actor=s.rep and b.starts<=clock_timestamp() and b.expires>clock_timestamp() and b.revoked is null');
 if exists(select from pg_proc where oid in ('sales_intake.record_action(uuid,text)'::regprocedure,'public.yello_signed_intake(text,text,text,uuid)'::regprocedure) and (prosrc like '%yello_rep_%' or prosrc not like '%sales_intake.assignment%')) then raise exception 'Unexpected assignment contract';end if;
end $patch$;
commit;
