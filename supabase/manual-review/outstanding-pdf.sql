begin;
set local lock_timeout='2s';
set local search_path=pg_catalog,pg_temp;
do $patch$
declare f text;
begin
 if current_user<>'postgres' or (select system_identifier::text from pg_control_system()) is distinct from '7707768362984748398'
 or (select md5(replace(prosrc,chr(13),'')) from pg_proc where oid='public.yello_manual_pdf(text,text,jsonb)'::regprocedure) is distinct from '93a75bea7536c842e128fc45bdc7f147'
 then raise exception 'Unexpected target';end if;
 f:=replace(pg_get_functiondef('public.yello_manual_pdf(text,text,jsonb)'::regprocedure),chr(13),'');
 f:=replace(f,'prior integer;', 'flags jsonb; prior integer;');
 f:=replace(f,'if d is null', $body$flags:=p_review->'checks';
 if jsonb_typeof(flags) is distinct from 'object' or not (flags ?& array['signature','customerSite','productsQuantities','prices','revisionAmendments'])
 or flags-array['signature','customerSite','productsQuantities','prices','revisionAmendments'] <> '{}'::jsonb
 or exists(select from jsonb_each(flags) where jsonb_typeof(value)<>'boolean')
 or not (flags @> '{"signature":true,"customerSite":true}') then raise insufficient_privilege;end if;
 if d is null$body$);
 f:=replace(f,'''checks'',required','''checks'',flags');
 f:=replace(f,'values(c.id,actor_id,sid,d,required);',$body$values(c.id,actor_id,sid,d,flags);
 if flags<>required then
   if flags->>'productsQuantities'='false' then c.checks:=array_append(c.checks,'Verify products, quantities and extras against the signed proposal.');end if;
   if flags->>'prices'='false' then c.checks:=array_append(c.checks,'Verify prices and payment details against the signed proposal.');end if;
   if flags->>'revisionAmendments'='false' then c.checks:=array_append(c.checks,'Verify the signed revision and any applicable amendments.');end if;
   c.snapshot:=c.snapshot||jsonb_build_object('kind','Management Approval Submission','outstanding',c.documents||c.checks||c.nmi||c.finance);
 end if;$body$);
 execute f;
 if (select md5(replace(prosrc,chr(13),'')) from pg_proc where oid='public.yello_manual_pdf(text,text,jsonb)'::regprocedure) is distinct from '3537fa1a7b4e81b3018420313e879b0a'
 or has_function_privilege('anon','public.yello_manual_pdf(text,text,jsonb)','execute')
 or not has_function_privilege('authenticated','public.yello_manual_pdf(text,text,jsonb)','execute')
 then raise exception 'Reader verification failed';end if;
end$patch$;
commit;
