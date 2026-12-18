begin;
set local search_path=pg_catalog,pg_temp;
set local lock_timeout='2s';
do $$begin
 if current_user<>'postgres' or (select system_identifier::text from pg_control_system()) is distinct from '7707768362984748398'
 or to_regprocedure('public.yello_signed_intake(text,text,text,uuid)') is null
 or (select encode(sha256(convert_to(replace(prosrc,chr(13),''),'UTF8')),'hex') from pg_proc
     where oid='public.yello_sales_owner(text,uuid,integer,uuid,integer)'::regprocedure)
    is distinct from 'd0063c186a48c6c1e6bf23d9f8229d3750b2e814ea6bbecfb20edd64cb4bc05f'
 then raise exception 'Expected Sales test project only';end if;
end$$;
create or replace function public.yello_sales_owner(mode text,entry uuid,version_no integer,choice uuid,expected integer)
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
commit;
