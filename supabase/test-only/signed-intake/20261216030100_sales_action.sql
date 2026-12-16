begin;
set local lock_timeout='2s';
do $$begin
 if current_user<>'postgres' or (select system_identifier::text from pg_control_system()) is distinct from '7707768362984748398' or (select md5(replace(prosrc,chr(13),'')) from pg_proc where oid='sales_intake.record_action(uuid,text)'::regprocedure) is distinct from 'e766a47fa8e21c2643087a834c010f41' then raise exception 'Wrong target or implementation';end if;
end$$;
create function public.yello_signed_intake(p_mode text,p_lead text,p_client text,p_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare who jsonb; a uuid; result jsonb; receipt uuid; tab text;
begin
 who:=public.yello_sales_prototype_session(); a:=(who->>'actor')::uuid;
 if a is null or a is distinct from auth.uid() or auth.jwt()->>'role' is distinct from 'authenticated'
 or not exists(select from auth.users u join auth.sessions h on h.user_id=u.id
 where u.id=a and h.id=(who->>'session_id')::uuid and u.deleted_at is null and u.email_confirmed_at is not null
 and (u.banned_until is null or u.banned_until<=clock_timestamp()) and (h.not_after is null or h.not_after>clock_timestamp()))
 or p_mode is null or p_mode not in ('review','queue','declare','approve','return')
 or (p_id is null)<>(p_mode in ('review','queue')) then raise insufficient_privilege;end if;
 tab:=case when p_mode in ('review','declare') then 'rep' else 'management' end;
 if tab='rep' and (nullif(btrim(p_lead),'') is null or nullif(btrim(p_client),'') is null)
 or tab='management' and (p_lead is not null or p_client is not null) then raise insufficient_privilege;end if;
 if p_id is not null then
  if tab='rep' and not exists(select from sales_intake.signed_submission s join sales_intake.sale r using(sale_id)
    where s.id=p_id and r.lead_id=p_lead and r.client_id=p_client and s.rep=a) then raise insufficient_privilege;end if;
  receipt:=sales_intake.record_action(p_id,p_mode);
 end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'sale',s.sale_id,'revision',s.revision,
 'client',r.client_id,'kind',s.snapshot->>'kind','outstanding',s.snapshot->'outstanding',
 'status',case when q.submission is not null then 'received' when d.action='return' then 'returned'
 when x.submission is not null then 'pending' else 'ready' end) order by s.sale_id),'[]'::jsonb) into result
 from sales_intake.signed_submission s join sales_intake.sale r using(sale_id)
 join public.yello_rep_leads l on l.lead_id=r.lead_id and l.assigned_rep_id=s.rep
 join public.yello_rep_memberships m on m.user_id=s.rep and m.active
 left join sales_intake.declaration x on x.submission=s.id and x.actor=s.rep
 left join sales_intake.decision d on d.submission=s.id
 left join sales_intake.receipt q on q.submission=s.id and exists(
 select from wm_endpoint.signed_order w join wm_endpoint.root t on t.id=w.root_id where w.event_id=q.event_id
 and w.root_id=r.root_id and t.sale_id=s.sale_id and t.client_id=r.client_id and w.source_id=s.id and w.source_version=s.revision
 and w.order_version=1 and w.snapshot=s.snapshot and not exists(select from wm_endpoint.signed_order n where n.root_id=t.id and (n.source_version,n.order_version)>(w.source_version,w.order_version)))
 where (p_id is null or s.id=p_id) and not exists(select from sales_intake.signed_submission n where n.sale_id=s.sale_id and n.revision>s.revision)
 and ((tab='rep' and s.rep=a and r.lead_id=p_lead and r.client_id=p_client)
 or (tab='management' and x.submission is not null and s.rep<>a and s.snapshot->'outstanding'<>'[]'::jsonb
 and exists(select from sales_intake.management_scope g where g.submission=s.id and g.actor=a and g.revoked_at is null and g.expires_at>clock_timestamp())));
 if p_id is not null and (jsonb_array_length(result)<>1 or ((result->0->>'status'='received')<>(receipt is not null))) then raise insufficient_privilege;end if;
 return result;
end$$;
revoke all on function public.yello_signed_intake(text,text,text,uuid) from public,anon,service_role,authenticated;
grant execute on function public.yello_signed_intake(text,text,text,uuid) to authenticated;
commit;
