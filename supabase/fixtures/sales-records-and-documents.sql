-- Run only in the verified yello-crm-test project.
begin;

-- set local yello.rep_signin_project_url = 'https://bbkgwqoigmznxirztkii.supabase.co';

do $$
begin
  if current_setting('yello.rep_signin_project_url', true)
     is distinct from 'https://bbkgwqoigmznxirztkii.supabase.co'
     or (select system_identifier from pg_catalog.pg_control_system())
        is distinct from 7707768362984748398::bigint then
    raise exception 'Verify the approved yello-crm-test project before applying Sales permissions';
  end if;
end;
$$;

do $$
declare f record; rep uuid; stored yello_rep_private.completed_sales; doc yello_rep_private.sales_documents;
begin
 for f in select * from (values
 ('A','PL-TEST-001','QA-SALE-A',1320025,'22222222-0000-4000-8000-000000000001'::uuid),
 ('B','PL-TEST-002','QA-SALE-B',1599000,'22222222-0000-4000-8000-000000000002'::uuid)
 ) s(label,lead,sale,total,id) loop
 select r.user_id into strict rep from public.yello_rep_memberships r join public.yello_rep_leads l on l.assigned_rep_id=r.user_id
 where l.lead_id=f.lead and l.client_display_name='Test Client '||f.label and r.display_name='Test Sales Rep '||f.label and r.active;
 insert into yello_rep_private.completed_sales values(f.sale,f.lead,rep,date '2026-11-30','Synthetic PV system',f.total) on conflict do nothing;
 select * into strict stored from yello_rep_private.completed_sales where sale_id=f.sale;
 if (stored.lead_id,stored.completed_by,stored.signed_total_cents,stored.completed_on,stored.system_description)
 is distinct from (f.lead,rep,f.total::bigint,date '2026-11-30','Synthetic PV system'::text) then raise exception 'Sale fixture conflict'; end if;
 insert into yello_rep_private.sales_documents values(f.id,'client',f.lead,'Test contract '||f.label,'test-contract-'||f.label||'.txt','text/plain',
 convert_to('Synthetic test contract for Client '||f.label||'.','UTF8')) on conflict do nothing;
 select * into strict doc from yello_rep_private.sales_documents where document_id=f.id;
 if (doc.kind,doc.lead_id,doc.title,doc.filename,doc.mime_type,doc.content) is distinct from
 ('client'::text,f.lead,'Test contract '||f.label,'test-contract-'||f.label||'.txt','text/plain'::text,
 convert_to('Synthetic test contract for Client '||f.label||'.','UTF8')) then raise exception 'Document fixture conflict'; end if;
 end loop;
 insert into yello_rep_private.sales_documents values('22222222-0000-4000-8000-000000000003','template',null,
 'Blank site checklist','blank-site-checklist.txt','text/plain',convert_to('Site checklist: __________________','UTF8')) on conflict do nothing;
 select * into strict doc from yello_rep_private.sales_documents where document_id='22222222-0000-4000-8000-000000000003';
 if (doc.kind,doc.lead_id,doc.title,doc.filename,doc.mime_type,doc.content) is distinct from
 ('template'::text,null::text,'Blank site checklist'::text,'blank-site-checklist.txt'::text,'text/plain'::text,convert_to('Site checklist: __________________','UTF8'))
 then raise exception 'Template fixture conflict'; end if;
end;
$$;
commit;
