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

-- Read-only Sales projection. The upstream Sale ID is supplied by the importer.
create table yello_rep_private.completed_sales (
 sale_id text primary key check (length(btrim(sale_id)) between 1 and 120),
 lead_id text not null references public.yello_rep_leads,
 completed_by uuid not null references public.yello_rep_memberships,
 completed_on date not null, system_description text not null,
 signed_total_cents bigint not null check(signed_total_cents>=0)
);
create index on yello_rep_private.completed_sales(completed_by,completed_on desc,sale_id);
create table yello_rep_private.sales_documents (
 document_id uuid primary key, kind text not null check(kind in ('template','client')),
 lead_id text references public.yello_rep_leads, title text not null check(btrim(title)<>''),
 filename text not null check(btrim(filename)<>''), mime_type text not null,
 content bytea not null, check((kind='template')=(lead_id is null))
);
create index on yello_rep_private.sales_documents(lead_id,kind);
alter table yello_rep_private.completed_sales enable row level security;
alter table yello_rep_private.sales_documents enable row level security;
revoke all on yello_rep_private.completed_sales,yello_rep_private.sales_documents from public,anon,authenticated;

-- Both metadata and file reads go through this same ownership check.
create function yello_rep_private.can_read_sales_file(p_lead text)
returns boolean language sql stable security definer set search_path='' as $$
 select yello_rep_private.has_current_session() and (
 public.yello_sales_director_identity() is not null or
 (yello_rep_private.has_active_rep_membership() and (p_lead is null or exists (
   select 1 from public.yello_rep_leads l where l.lead_id=p_lead and l.assigned_rep_id=auth.uid()))));
$$;
revoke all on function yello_rep_private.can_read_sales_file(text) from public,anon,authenticated;
create function public.yello_sales_documents(p_lead text default null,p_scope text default 'all',p_offset integer default 0)
returns table(id uuid,title text,filename text,kind text,client text)
language sql stable security definer set search_path='' as $$
 select d.document_id,d.title,d.filename,d.kind,l.client_display_name
 from yello_rep_private.sales_documents d left join public.yello_rep_leads l using(lead_id)
 where (p_lead is null or d.lead_id=p_lead) and (p_scope='all' or d.kind=p_scope)
 and yello_rep_private.can_read_sales_file(d.lead_id)
 order by d.title,d.document_id limit 26 offset greatest(0,p_offset);
$$;
create function public.yello_sales_document_content(p_id uuid)
returns table(filename text,mime_type text,body text)
language sql stable security definer set search_path='' as $$
 select d.filename,d.mime_type,encode(d.content,'base64') from yello_rep_private.sales_documents d
 where d.document_id=p_id and yello_rep_private.can_read_sales_file(d.lead_id);
$$;
create function public.yello_completed_sales(p_id text default null,p_offset integer default 0)
returns table(sale_id text,client text,rep text,completed_on date,system_description text,signed_total_cents bigint,lead_id text)
language sql stable security definer set search_path='' as $$
 select s.sale_id,l.client_display_name,r.display_name,s.completed_on,s.system_description,s.signed_total_cents,
 case when yello_rep_private.can_read_sales_file(s.lead_id) then s.lead_id end
 from yello_rep_private.completed_sales s join public.yello_rep_leads l on s.lead_id=l.lead_id
 join public.yello_rep_memberships r on r.user_id=s.completed_by
 where (p_id is null or s.sale_id=p_id) and yello_rep_private.has_current_session() and
 (public.yello_sales_director_identity() is not null or (s.completed_by=auth.uid() and yello_rep_private.has_active_rep_membership()))
 order by s.completed_on desc,s.sale_id limit 26 offset greatest(0,p_offset);
$$;
revoke all on function public.yello_sales_documents(text,text,integer),public.yello_sales_document_content(uuid),public.yello_completed_sales(text,integer) from public,anon,authenticated;
grant execute on function public.yello_sales_documents(text,text,integer),public.yello_sales_document_content(uuid),public.yello_completed_sales(text,integer) to authenticated;
notify pgrst,'reload schema';
commit;
