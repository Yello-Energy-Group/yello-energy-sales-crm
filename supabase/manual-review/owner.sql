begin;
set local search_path=pg_catalog,pg_temp;
set local lock_timeout='2s';
do $$begin
 if current_user<>'postgres' or (select system_identifier::text from pg_control_system()) is distinct from '7707768362984748398'
 or to_regprocedure('public.yello_signed_intake(text,text,text,uuid)') is null
 then raise exception 'Expected Sales test project only';end if;
end$$;
-- Provisioned independently. Neither the owner nor a reviewer can enrol an account.
create table sales_intake.review_designation(
 id uuid primary key default gen_random_uuid(), actor uuid not null references auth.users,
 kind text not null check(kind in ('owner','reviewer')), label text not null check(length(trim(label)) between 1 and 80),
 starts timestamptz not null, ends timestamptz not null, revoked timestamptz,
 check(isfinite(starts) and isfinite(ends) and ends>starts)
);
create unique index one_sales_owner on sales_intake.review_designation(kind) where kind='owner' and revoked is null;
create unique index one_sales_designation on sales_intake.review_designation(actor) where revoked is null;
create unique index one_sales_label on sales_intake.review_designation(lower(trim(label))) where revoked is null;
create table sales_intake.review_assignment_log(
 id uuid primary key default gen_random_uuid(), submission uuid not null references sales_intake.signed_submission,
 sequence_no integer not null, reviewer uuid not null references sales_intake.review_designation,
 assigned_by uuid not null references sales_intake.review_designation, session_id uuid not null,
 operation text not null check(operation in ('assign','revoke')), at_time timestamptz not null default clock_timestamp(),
 ends timestamptz not null, unique(submission,sequence_no)
);
alter table sales_intake.review_designation enable row level security;
alter table sales_intake.review_assignment_log enable row level security;
revoke all on sales_intake.review_designation,sales_intake.review_assignment_log from public,anon,authenticated,service_role;
create trigger preserve_assignment_log before update or delete on sales_intake.review_assignment_log
 for each row execute function sales_intake.immutable();
create function sales_intake.retire_reviewer() returns trigger language plpgsql set search_path='' as $$
begin
 if old.revoked is not null or new.revoked is null or (to_jsonb(old)-'revoked')<>(to_jsonb(new)-'revoked') then raise insufficient_privilege;end if;
 new.revoked:=clock_timestamp();
 update sales_intake.management_scope g set revoked_at=new.revoked
 from sales_intake.review_assignment_log l where g.authority_ref=l.id::text and g.submission=l.submission
 and l.reviewer=old.id and g.actor=old.actor and g.revoked_at is null;
 return new;
end$$;
revoke all on function sales_intake.retire_reviewer() from public,anon,authenticated,service_role;
create trigger retire_reviewer before update on sales_intake.review_designation for each row execute function sales_intake.retire_reviewer();
create trigger keep_designation before delete on sales_intake.review_designation for each row execute function sales_intake.immutable();
create function public.yello_sales_owner(mode text,entry uuid,version_no integer,choice uuid,expected integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare ident jsonb; a uuid; sid uuid; owner_row record; rep_end timestamptz;
 person sales_intake.review_designation; s sales_intake.signed_submission; head integer; ref uuid; cutoff timestamptz; output jsonb;
begin
 ident:=public.yello_sales_prototype_session();a:=(ident->>'actor')::uuid;sid:=(ident->>'session_id')::uuid;
 if a is null or a is distinct from auth.uid() or auth.jwt()->>'role' is distinct from 'authenticated'
 or mode is null or mode not in ('access','list','assign','revoke') then raise insufficient_privilege;end if;
 select d.id,d.ends,least(d.ends,to_timestamp((ident->>'expires_at')::bigint),h.not_after) as deadline into owner_row
 from sales_intake.review_designation d join auth.users u on u.id=d.actor join auth.sessions h on h.user_id=u.id
 where d.kind='owner' and d.actor=a and d.revoked is null and d.starts<=clock_timestamp() and h.id=sid
 and u.deleted_at is null and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=clock_timestamp())
 and (ident->>'expires_at')::bigint>extract(epoch from clock_timestamp()) for share of d,u,h;
 if not found then return null;end if;
 cutoff:=owner_row.deadline;
 if cutoff<=clock_timestamp() then return null;end if;
 if mode='access' then return jsonb_build_object('until',floor(extract(epoch from cutoff)*1000)::bigint);end if;
 if mode in ('assign','revoke') then
  select * into strict s from sales_intake.signed_submission where id=entry and revision=version_no;
  perform from sales_intake.sale where sale_id=s.sale_id for update;
  select * into strict person from sales_intake.review_designation where id=choice and kind='reviewer' for update;
  select coalesce(max(sequence_no),0) into head from sales_intake.review_assignment_log where submission=entry;
  if expected is distinct from head or s.rep in (a,person.actor) or person.actor=a or s.snapshot->>'kind'<>'Management Approval Submission'
    or not exists(select from sales_intake.declaration where submission=entry and actor=s.rep) then raise insufficient_privilege;end if;
  if mode='assign' then
   select b.expires into strict rep_end from sales_intake.assignment b
    where b.sale_id=s.sale_id and b.actor=s.rep and b.revoked is null
      and b.starts<=clock_timestamp() and b.expires>clock_timestamp() for share;
   if person.revoked is not null or person.starts>clock_timestamp() or person.ends<=clock_timestamp()
    or not exists(select from auth.users where id=person.actor and deleted_at is null and email_confirmed_at is not null
      and (banned_until is null or banned_until<=clock_timestamp()))
    or exists(select from sales_intake.signed_submission where sale_id=s.sale_id and revision>s.revision)
    or exists(select from sales_intake.decision where submission=entry)
    or exists(select from sales_intake.receipt where submission=entry)
    or exists(select from sales_intake.management_scope g where g.revoked_at is null and g.expires_at>clock_timestamp()
      and (g.submission=entry or (g.actor=person.actor and not exists(select from sales_intake.decision where submission=g.submission))))
   then raise insufficient_privilege;end if;
  else
   update sales_intake.management_scope g set revoked_at=clock_timestamp() from sales_intake.review_assignment_log l
    where g.submission=entry and g.actor=person.actor and g.revoked_at is null and g.expires_at>clock_timestamp()
    and l.submission=entry and l.sequence_no=head and l.reviewer=choice and l.id::text=g.authority_ref and l.operation='assign';
   if not found then raise insufficient_privilege;end if;
  end if;
  insert into sales_intake.review_assignment_log(submission,sequence_no,reviewer,assigned_by,session_id,operation,ends)
   values(entry,head+1,choice,owner_row.id,sid,mode,least(person.ends,owner_row.ends,rep_end)) returning id into ref;
  if mode='assign' then
   insert into sales_intake.management_scope(submission,actor,authority_ref,expires_at)
    values(entry,person.actor,ref::text,least(person.ends,owner_row.ends,rep_end))
    on conflict(submission,actor) do update set authority_ref=excluded.authority_ref,expires_at=excluded.expires_at,revoked_at=null
    where sales_intake.management_scope.revoked_at is not null or sales_intake.management_scope.expires_at<=clock_timestamp();
   if not found then raise insufficient_privilege;end if;
  end if;
  if cutoff<=clock_timestamp() then raise insufficient_privilege;end if;
  return jsonb_build_object('sequence',head+1,'operation',mode);
 end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'sale',t.sale_id,'revision',t.revision,
  'sequence',coalesce(last_op.sequence_no,0),'options',case when assigned.actor is not null then '[]'::jsonb else
   (select coalesce(jsonb_agg(jsonb_build_object('id',d.id,'label',d.label) order by d.label),'[]'::jsonb)
    from sales_intake.review_designation d join auth.users u on u.id=d.actor where d.kind='reviewer' and d.revoked is null
    and d.actor not in (t.rep,a) and d.starts<=clock_timestamp() and d.ends>clock_timestamp() and u.deleted_at is null
    and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<=clock_timestamp())
    and not exists(select from sales_intake.management_scope g where g.actor=d.actor and g.revoked_at is null
     and g.expires_at>clock_timestamp() and not exists(select from sales_intake.decision where submission=g.submission))) end,
  'assigned',case when assigned.actor is null then null else jsonb_build_object('id',active.id,'label',active.label) end)
  order by t.sale_id,t.revision),'[]'::jsonb) into output
 from sales_intake.signed_submission t join sales_intake.declaration signed on signed.submission=t.id and signed.actor=t.rep
 left join lateral (select * from sales_intake.review_assignment_log l where l.submission=t.id order by sequence_no desc limit 1) last_op on true
 left join sales_intake.management_scope assigned on assigned.submission=t.id and assigned.revoked_at is null and assigned.expires_at>clock_timestamp()
 left join sales_intake.review_designation active on active.id=last_op.reviewer and last_op.id::text=assigned.authority_ref and active.actor=assigned.actor
 where t.rep<>a and t.snapshot->>'kind'='Management Approval Submission'
 and (active.id is not null or (assigned.actor is null and exists(
 select from sales_intake.assignment b where b.sale_id=t.sale_id and b.actor=t.rep
 and b.revoked is null and b.starts<=clock_timestamp() and b.expires>clock_timestamp())
 and not exists(select from sales_intake.decision where submission=t.id)
 and not exists(select from sales_intake.receipt where submission=t.id)
 and not exists(select from sales_intake.signed_submission newer where newer.sale_id=t.sale_id and newer.revision>t.revision)));
 if cutoff<=clock_timestamp() then raise insufficient_privilege;end if;
 return jsonb_build_object('until',floor(extract(epoch from cutoff)*1000)::bigint,'rows',output);
exception when no_data_found or too_many_rows then raise insufficient_privilege;
end$$;
revoke all on function public.yello_sales_owner(text,uuid,integer,uuid,integer) from public,anon,authenticated,service_role;
grant execute on function public.yello_sales_owner(text,uuid,integer,uuid,integer) to authenticated;
commit;
