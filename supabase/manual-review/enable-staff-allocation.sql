begin;
set local lock_timeout='3s';
set local search_path=pg_catalog,pg_temp;
do $pin$begin
 if current_user<>'postgres' or (select system_identifier::text from pg_control_system()) is distinct from '7707768362984748398'
 or (select count(*) from (values
 ('public.yello_allocation_workspace()','27525474d3e8400619b45c99f0649a1e6d2a4a5ca9fdd2b5c1cb20f1a7043585'),
 ('public.yello_allocator_identity()','aac189a998e72d3d2712e8eb9db2e072f20bfbb5895da0b57a656fb8ccd6f9e5'),
 ('public.yello_assign_lead(text,text,uuid,text,text)','af5e694722c7051d7423c540e78e0bbe9c3a6e96199fff7b3af6525d519294c5'),
 ('public.yello_sales_prototype_session()','0c1e9a351d16c1c8b3fc7e66d80920d7e24ccbb40ec8086bf4eaf0fc8bace36a'),
 ('public.yello_staff_begin_contract(text)','38c90a891a1fe4642de462a6ad4fb8e670f3e2bb2ef5e048fcf221cec4a7bf4f'),
 ('public.yello_staff_lead_form(uuid,jsonb,text)','cf41e4350aa3cee7a8639728b90b4c85d798e5b849a01b13dc6acb98fadd6e5c'),
 ('public.yello_staff_qualified_deal(text,text,text,uuid)','195c94f958723e1a8597beeca1b7885872a6b9b9b6dfc8acbe066102e4f55c05') ) wanted(sig,pin)
 join pg_proc p on p.oid=to_regprocedure(sig) and p.proowner='postgres'::regrole
 and encode(sha256(convert_to(p.prosrc,'UTF8')),'hex')=pin)<>7
 then raise exception 'Unexpected Sales test baseline';end if;
end $pin$;

do $check$begin
 if exists(select from sales_intake.staff_lead_scope where starts_at<=now() and ends_at>now() and revoked_at is null)
 or (select count(*) from yello_rep_private.allocator_grants)<>1
 or not exists(select from pg_proc p where p.oid='public.yello_staff_allocate(uuid,jsonb,uuid,text)'::regprocedure and p.prosecdef and p.proowner='postgres'::regrole
  and p.proconfig=array['search_path=pg_catalog, pg_temp']
  and encode(sha256(convert_to(p.prosrc,'UTF8')),'hex')='611d86d884e3d184b9a44df4665388cae79c737514ffac32ab2fe703cd94d8ea')
 then raise exception 'Review active scopes or allocation source';end if;
end $check$;
-- The original session and designated allocator are checked on every request.
grant execute on function public.yello_staff_allocate(uuid,jsonb,uuid,text) to authenticated;
commit;
