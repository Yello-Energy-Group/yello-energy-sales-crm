begin;
set local lock_timeout='2s';
set local search_path=pg_catalog,pg_temp;
do $$begin
 if current_user<>'postgres' or (select system_identifier::text from pg_control_system()) is distinct from '7707768362984748398'
 or (select md5(replace(prosrc,chr(13),'')) from pg_proc where oid='public.yello_sales_prototype_session()'::regprocedure) is distinct from 'afb3d3c30e3a5362f1cf968ba0a22297'
 then raise exception 'Unexpected target'; end if;
end$$;
create function public.yello_assigned_submissions() returns jsonb
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare who jsonb; a uuid; sid uuid; result jsonb;
begin
 who:=public.yello_sales_prototype_session(); a:=(who->>'actor')::uuid; sid:=(who->>'session_id')::uuid;
 if a is null or sid is null or a is distinct from auth.uid() or auth.jwt()->>'role' is distinct from 'authenticated'
 or sid is distinct from (auth.jwt()->>'session_id')::uuid
 or not coalesce((who->>'expires_at')::bigint>extract(epoch from clock_timestamp()),false)
 or not exists(select from auth.sessions h join auth.users u on h.user_id=u.id
 where h.id=sid and h.user_id=a and u.deleted_at is null and u.email_confirmed_at is not null
 and (h.not_after is null or h.not_after>clock_timestamp()) and (u.banned_until is null or u.banned_until<=clock_timestamp()))
 then raise insufficient_privilege; end if;
 select coalesce(jsonb_agg(jsonb_build_object('lead',s.lead_id,'client',s.client_id,'sale',s.sale_id,
 'until',floor(extract(epoch from g.expires)*1000)) order by s.sale_id),'[]'::jsonb) into result
 from sales_intake.assignment g join sales_intake.sale s on s.sale_id=g.sale_id
 join public.yello_rep_memberships m on m.user_id=g.actor and m.active
 where g.actor=a and g.revoked is null and g.starts<=clock_timestamp() and g.expires>clock_timestamp()
 and (exists(select from sales_intake.pdf_candidate c where c.rep=a and c.sale_id=s.sale_id and c.expires>clock_timestamp())
 or exists(select from sales_intake.signed_submission r where r.rep=a and r.sale_id=s.sale_id));
 return result;
end$$;
revoke all on function public.yello_assigned_submissions() from public,anon,service_role,authenticated;
grant execute on function public.yello_assigned_submissions() to authenticated;
commit;
