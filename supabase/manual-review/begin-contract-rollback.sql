begin;
set local lock_timeout='2s';
set local search_path=pg_catalog,pg_temp;
do $guard$begin
 if current_user<>'postgres' or (select system_identifier::text from pg_control_system()) is distinct from '7707768362984748398'
 or exists(select from sales_intake.assignment where authority_ref like 'begin-contract:%')
 then raise exception 'Wrong target or existing reservations';end if;
end$guard$;
lock table sales_intake.assignment in share row exclusive mode;
do $check$begin
 if (select count(*) from pg_proc p where oid in ('public.yello_qa_begin_contract(text)'::regprocedure,'sales_intake.begin_contract(text,text,uuid)'::regprocedure,'sales_intake.keep_contract_revocation()'::regprocedure,'sales_intake.retire_contract_assignment()'::regprocedure)
 and proowner='postgres'::regrole and proacl is not null and proconfig=array['search_path=pg_catalog, pg_temp']
 and not exists(select from aclexplode(proacl) a where a.grantee<>proowner and (p.oid<>'public.yello_qa_begin_contract(text)'::regprocedure or a.grantee<>'authenticated'::regrole or a.is_grantable)))<>4
 or not has_function_privilege('authenticated','public.yello_qa_begin_contract(text)','execute')
 or exists(select from sales_intake.assignment where authority_ref like 'begin-contract:%')
 then raise exception 'Unexpected permission or reservation';end if;
end$check$;

drop trigger protect_reservation on sales_intake.assignment;
drop trigger retire_reserved_lead on public.yello_rep_leads;
drop trigger retire_reserved_trial on sales_intake.lead_form_trial;
drop trigger retire_reserved_membership on public.yello_rep_memberships;
drop function public.yello_qa_begin_contract(text);
drop function sales_intake.begin_contract(text,text,uuid);
drop function sales_intake.keep_contract_revocation();
drop function sales_intake.retire_contract_assignment();
commit;
