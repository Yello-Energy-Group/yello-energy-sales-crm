-- Test project only. Same two signatures, owners and grants. Apply with the
-- matching Sales preview. Old unbound decision forms must be reopened.
begin;
set local lock_timeout='2s';
set local statement_timeout='12s';
set local search_path=pg_catalog,pg_temp;
do $project$begin
 if current_user<>'postgres' or (select system_identifier::text from pg_control_system()) is distinct from '7707768362984748398'
 then raise exception 'Unexpected test project';end if;
end$project$;
do $binding$
declare
 entry regprocedure:='public.yello_signed_intake(text,text,text,uuid)'::regprocedure;
 writer regprocedure:='sales_intake.record_action(uuid,text)'::regprocedure;
 api text; action text;
 later constant text:='(n.source_version,n.order_version)>(w.source_version,w.order_version)';
 other constant text:='(n.source_version,n.source_id)<>(w.source_version,w.source_id)';
 -- Use the same assignment fingerprint on queue, locked write and acknowledgement.
 -- The scope reference itself never leaves the database.
 stamp constant text:=$stamp$encode(sha256(convert_to(jsonb_build_array(
   g.actor,g.submission,g.authority_ref,extract(epoch from g.expires_at),
   (who->>'session_id')::uuid)::text,'UTF8')),'hex')$stamp$;
begin
 if not exists(select from pg_proc where oid=entry and prosecdef and proowner='postgres'::regrole
   and encode(sha256(convert_to(replace(prosrc,chr(13),''),'UTF8')),'hex')='49b3813c20bc6e8a508e1c63ffe613e3f74fb1f7d07ba290393c5926e41a53d1')
 or not exists(select from pg_proc where oid=writer and not prosecdef and proowner='postgres'::regrole
   and encode(sha256(convert_to(replace(prosrc,chr(13),''),'UTF8')),'hex')='378d0ab5266be98f226061038a09adb34b43ba03a98216cfaaabe7e14f3a4cfb')
 or not has_function_privilege('authenticated',entry,'execute')
 or exists(select from pg_roles where rolname in ('anon','authenticated','service_role','wm_preview_app')
   and (has_function_privilege(oid,writer,'execute') or (rolname<>'authenticated' and has_function_privilege(oid,entry,'execute'))))
 then raise exception 'Unexpected Sales intake baseline';end if;

 -- A later Work version of the same source does not undo the original receipt.
 -- Still require the exact original event, root, client, source and snapshot.
 action:=replace(pg_get_functiondef(writer),later,other);
 api:=replace(pg_get_functiondef(entry),later,other);
 api:=replace(api,'declare who jsonb;', 'declare expected text; who jsonb;');
 api:=replace(api,'who:=public.yello_sales_prototype_session();',$parse$
 if p_mode ~ '^(approve|return):[0-9a-f]{64}$' then
   expected:=split_part(p_mode,':',2);
   p_mode:=split_part(p_mode,':',1);
 elsif p_mode in ('approve','return') then raise insufficient_privilege;
 end if;
 who:=public.yello_sales_prototype_session();$parse$);
 -- Lock the sale first, as in the owner assignment function and record_action.
 -- Hold the exact scope through the decision, even if the reviewer is unchanged.
 api:=replace(api,'receipt:=sales_intake.record_action(p_id,p_mode);',replace($lock$
  if tab='management' then
   perform from sales_intake.sale r join sales_intake.signed_submission s using(sale_id)
    where s.id=p_id and s.rep<>a for update of r;
   if not found then raise insufficient_privilege;end if;
   perform from sales_intake.management_scope g where g.submission=p_id and g.actor=a
    and g.revoked_at is null and g.expires_at>clock_timestamp() and @stamp@=expected for share of g;
   if not found then raise insufficient_privilege;end if;
  end if;
  receipt:=sales_intake.record_action(p_id,p_mode);$lock$,'@stamp@',stamp));
 api:=replace(api,'else ''ready'' end) order by s.sale_id',replace($queue$else 'ready' end)
  ||case when tab='management' then jsonb_build_object('assignment',(
   select @stamp@ from sales_intake.management_scope g where g.submission=s.id and g.actor=a
    and g.revoked_at is null and g.expires_at>clock_timestamp()))
   else '{}'::jsonb end order by s.sale_id$queue$,'@stamp@',stamp));
 api:=replace(api,'return result;', $ack$
 if expected is not null and result->0->>'assignment' is distinct from expected then raise insufficient_privilege;end if;
 return result;$ack$);
 if strpos(api,other)=0 or strpos(action,other)=0 or strpos(api,'expected text;')=0
  or strpos(api,'expected:=split_part')=0 or strpos(api,'=expected for share of g')=0
  or strpos(api,'jsonb_build_object(''assignment''')=0 or strpos(api,'is distinct from expected')=0
 then raise exception 'Unexpected intake definition';end if;
 execute action;
 execute api;
 if (select encode(sha256(convert_to(replace(prosrc,chr(13),''),'UTF8')),'hex') from pg_proc where oid=writer)
      is distinct from '506f310ed438d6fc673907177c55e8d47b81e5f1b3e59dcaaccfa279d0c10920'
 or (select encode(sha256(convert_to(replace(prosrc,chr(13),''),'UTF8')),'hex') from pg_proc where oid=entry)
      is distinct from '592f3382a3894d7399c742e00fc544ac60644a3d1cfc5a20fd7eb01cde27f279'
 then raise exception 'Unexpected patched functions';end if;
end$binding$;
commit;
