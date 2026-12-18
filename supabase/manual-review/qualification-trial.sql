begin;
set local lock_timeout='2s';
set local search_path=pg_catalog,pg_temp;
do $guard$
declare
 k oid:='public.yello_qa_qualified_deal(text,text,text,uuid)'::regprocedure;
 t sales_intake.lead_form_trial;
 old_body text; new_body text; deadline timestamptz;
begin
 if current_user<>'postgres' or (select system_identifier::text from pg_control_system()) is distinct from '7707768362984748398'
 or exists(select from sales_intake.qualified_deal)
 or not exists(select from pg_proc where oid='public.yello_rep_lead_form(uuid,jsonb,text)'::regprocedure
 and proowner='postgres'::regrole and prosecdef and encode(sha256(convert_to(replace(prosrc,chr(13),''),'UTF8')),'hex')='e02ded4ae031054742bba442eb6639b2577fede96e6a9889aa92aecf8d2c7d0c')
 then raise exception 'Wrong target or state';end if;
 select prosrc into strict old_body from pg_proc where oid=k and prosecdef and proowner='postgres'::regrole
 and proconfig=array['search_path=pg_catalog, pg_temp'] and proacl is not null
 and not exists(select from aclexplode(proacl) a where a.grantee<>proowner)
 and encode(sha256(convert_to(prosrc,'UTF8')),'hex')='134709e4b6e23125d7302d1c5e8e4a4da35e9cd71e24d616f708875963761f38';
 select * into strict t from sales_intake.lead_form_trial where revoked_at is null and starts_at<=clock_timestamp() and ends_at>clock_timestamp() for share;
 if not exists(select from sales_intake.qa_monday_preflight q where q.qa_actor=t.actor) then raise exception 'Wrong QA rep';end if;
 deadline:=least(t.ends_at,'2026-12-18 23:11:25+11'::timestamptz);
 if deadline<=clock_timestamp() or t.ends_at-t.starts_at>interval '24 hours' or
 date_trunc('second',t.ends_at)<>'2026-12-18 23:11:25+11'::timestamptz then raise exception 'Trial differs';end if;
 new_body:=replace(old_body,' if p_lead is null',format($check$
 if clock_timestamp()>=to_timestamp(%L::numeric) or not exists(
 select from sales_intake.lead_form_trial tr where tr.actor=auth.uid()
 and encode(sha256(convert_to(tr.actor::text,'UTF8')),'hex')=%L
 and extract(epoch from tr.starts_at)=%L::numeric and extract(epoch from tr.ends_at)=%L::numeric
 and tr.revoked_at is null and tr.starts_at<=clock_timestamp() and tr.ends_at>clock_timestamp() for share)
 then raise insufficient_privilege;end if;
 if p_lead is null$check$,extract(epoch from deadline),encode(sha256(convert_to(t.actor::text,'UTF8')),'hex'),extract(epoch from t.starts_at),extract(epoch from t.ends_at)));
 if new_body=old_body then raise exception 'Missing trial guard';end if;
 execute replace(pg_get_functiondef(k),old_body,new_body);
 if (select prosrc from pg_proc where oid=k) is distinct from new_body then raise exception 'Wrong body';end if;
end$guard$;
grant execute on function public.yello_qa_qualified_deal(text,text,text,uuid) to authenticated;
do $verify$begin
 if has_function_privilege('anon','public.yello_qa_qualified_deal(text,text,text,uuid)','execute')
 or has_function_privilege('service_role','public.yello_qa_qualified_deal(text,text,text,uuid)','execute')
 or has_table_privilege('authenticated','sales_intake.qualified_deal','select,insert,update,delete')
 then raise exception 'Unexpected access';end if;
end$verify$;
commit;
