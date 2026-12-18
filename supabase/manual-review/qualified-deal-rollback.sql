begin;
set local lock_timeout='2s';
set local search_path=pg_catalog,pg_temp;
do $guard$begin
 if current_user<>'postgres' or (select system_identifier::text from pg_control_system()) is distinct from '7707768362984748398'
 then raise exception 'Wrong target';end if;
end$guard$;
lock table sales_intake.qualified_deal in access exclusive mode;
do $verify$begin
 if not exists(select from pg_proc where oid='public.yello_qa_qualified_deal(text,text,text,uuid)'::regprocedure and prosecdef and proowner='postgres'::regrole
 and proconfig=array['search_path=pg_catalog, pg_temp'] and proacl is not null
 and not exists(select from aclexplode(proacl) a where a.grantee<>proowner)
 and encode(sha256(convert_to(prosrc,'UTF8')),'hex')='134709e4b6e23125d7302d1c5e8e4a4da35e9cd71e24d616f708875963761f38')
 or not exists(select from pg_class where oid='sales_intake.qualified_deal'::regclass and relrowsecurity
 and relowner='postgres'::regrole and relacl is not null and not exists(select from aclexplode(relacl) a where a.grantee<>relowner))
 or exists(select from sales_intake.qualified_deal)
 then raise exception 'Unexpected qualification function, privileges or history';end if;
end$verify$;
drop function public.yello_qa_qualified_deal(text,text,text,uuid);
drop table sales_intake.qualified_deal;
commit;
