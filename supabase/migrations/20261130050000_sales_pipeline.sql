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


-- Sales owns this workflow. A deal follows the current lead owner. A completed
-- sale and its published commission keep the rep credited at completion.
create table yello_rep_private.sales_deals (
 lead_id text primary key references public.yello_rep_leads,
 stage text not null default 'New Deal' check(stage in ('New Deal','Project Assessment','Prepare Proposal','Proposal Sent','Follow Up','Negotiation','Timeframe','No Response','Sale Lost')),
 next_action text not null, revision integer not null default 0
);
create table yello_rep_private.sales_activity (
 event_id uuid primary key, lead_id text not null references public.yello_rep_leads,
 author uuid not null references public.yello_rep_memberships, author_name text not null,
 kind text not null, detail text not null, created_at timestamptz not null default clock_timestamp()
);
create index on yello_rep_private.sales_activity(lead_id,created_at desc);
-- Only shared files can be published as training material. Client attachments
-- keep their ownership even if a publisher supplies the wrong document ID.
alter table yello_rep_private.sales_documents add column training_resource boolean not null default false
 check(not training_resource or (kind='template' and lead_id is null));
create function public.yello_sales_training(p_offset integer default 0)
returns table(id uuid,title text,filename text)
language sql stable security definer set search_path='' as $$
 select d.document_id,d.title,d.filename from yello_rep_private.sales_documents d
 where d.training_resource and yello_rep_private.can_read_sales_file(d.lead_id)
 order by d.title,d.document_id limit 26 offset greatest(p_offset,0);
$$;
revoke all on function public.yello_sales_training(integer) from public,anon,authenticated;
grant execute on function public.yello_sales_training(integer) to authenticated;

alter table yello_rep_private.completed_sales add column published_commission_cents bigint check(published_commission_cents >= 0);
alter table yello_rep_private.sales_deals enable row level security;
alter table yello_rep_private.sales_activity enable row level security;
revoke all on yello_rep_private.sales_deals,yello_rep_private.sales_activity from public,anon,authenticated;

create function yello_rep_private.qualified_deal() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 insert into yello_rep_private.sales_deals(lead_id,next_action) values(new.lead_id,new.next_action) on conflict do nothing;
 return new;
end;
$$;
revoke all on function yello_rep_private.qualified_deal() from public,anon,authenticated;
create trigger yello_qualified_deal after insert or update of lead_status on public.yello_rep_leads
for each row when (new.lead_status='Qualified') execute function yello_rep_private.qualified_deal();
insert into yello_rep_private.sales_deals(lead_id,next_action)
 select lead_id,next_action from public.yello_rep_leads where lead_status='Qualified';

create function public.yello_sales_deals(p_id text default null,p_offset integer default 0)
returns table(lead_id text,client text,rep text,stage text,next_action text,revision integer,editable boolean)
language sql stable security definer set search_path='' as $$
 select d.lead_id,l.client_display_name,m.display_name,case when s.sold then 'Sale Won' else d.stage end,
 d.next_action,d.revision,coalesce(not s.sold and l.assigned_rep_id=auth.uid() and m.active,false)
 from yello_rep_private.sales_deals d join public.yello_rep_leads l using(lead_id)
 left join public.yello_rep_memberships m on m.user_id=l.assigned_rep_id
 cross join lateral (select exists(select from yello_rep_private.completed_sales c where c.lead_id=d.lead_id) as sold) s
 where (p_id is null or p_id=d.lead_id) and yello_rep_private.can_read_sales_file(d.lead_id)
 order by l.client_display_name,d.lead_id limit 26 offset greatest(p_offset,0);
$$;
create function public.yello_sales_activity(p_id text default null,p_offset integer default 0)
returns table(lead_id text,client text,author_name text,kind text,detail text,created_at timestamptz)
language sql stable security definer set search_path='' as $$
 select a.lead_id,l.client_display_name,a.author_name,a.kind,a.detail,a.created_at
 from yello_rep_private.sales_activity a join public.yello_rep_leads l using(lead_id)
 where (p_id is null or p_id=a.lead_id) and yello_rep_private.can_read_sales_file(a.lead_id)
 and (p_id is not null or a.kind in ('Call','Email','SMS','Meeting','Note'))
 order by a.created_at desc,a.event_id limit 26 offset greatest(p_offset,0);
$$;
create function public.yello_sales_commissions(p_offset integer default 0)
returns table(sale_id text,client text,rep text,completed_on date,amount bigint)
language sql stable security definer set search_path='' as $$
 select s.sale_id,l.client_display_name,m.display_name,s.completed_on,s.published_commission_cents
 from yello_rep_private.completed_sales s join public.yello_rep_leads l using(lead_id)
 join public.yello_rep_memberships m on m.user_id=s.completed_by
 where yello_rep_private.has_current_session() and (public.yello_sales_director_identity() is not null or
 (yello_rep_private.has_active_rep_membership() and s.completed_by=auth.uid()))
 order by s.completed_on desc,s.sale_id limit 26 offset greatest(p_offset,0);
$$;
create function public.yello_sales_dashboard()
returns table(leads bigint,open_deals bigint,completed bigint,signed_cents numeric)
language sql stable security definer set search_path='' as $$
 with viewer as (select public.yello_sales_director_identity() is not null as director),
 owned as (select l.lead_id from public.yello_rep_leads l,viewer v where v.director or l.assigned_rep_id=auth.uid()),
 sales as (select c.* from yello_rep_private.completed_sales c,viewer v where v.director or c.completed_by=auth.uid())
 select (select count(*) from owned),(select count(*) from yello_rep_private.sales_deals d join owned using(lead_id)
 where d.stage<>'Sale Lost' and not exists(select from yello_rep_private.completed_sales c where c.lead_id=d.lead_id)),
 (select count(*) from sales),(select coalesce(sum(signed_total_cents),0) from sales)
 where yello_rep_private.has_current_session() and (public.yello_sales_director_identity() is not null or yello_rep_private.has_active_rep_membership());
$$;

create function public.yello_save_sales_work(p_event uuid,p_lead text,p_action text,p_kind text,p_detail text,p_expected text,p_previous text)
returns text language plpgsql security definer set search_path='' as $$
declare
 l public.yello_rep_leads; d yello_rep_private.sales_deals; actor_name text;
 prior yello_rep_private.sales_activity; event_kind text; event_detail text;
begin
 select * into l from public.yello_rep_leads where lead_id=p_lead and assigned_rep_id=auth.uid() for update;
 if not found then raise insufficient_privilege; end if;
 select display_name into actor_name from public.yello_rep_memberships where user_id=auth.uid() and active for share;
 if not found or not yello_rep_private.has_unexpired_allocation_session() then raise insufficient_privilege; end if;
 if p_event is null or p_kind is null or p_detail is null or p_detail !~ '[^[:space:]]' or length(p_detail)>1000 then raise invalid_parameter_value; end if;
 event_detail=btrim(p_detail);
 if p_action='lead' and p_kind in ('New Lead','Working On It','Qualified','Nurture','Rejected') then
   event_kind='Lead updated'; event_detail=p_kind || ' · ' || event_detail;
 elsif p_action='deal' and p_kind in ('New Deal','Project Assessment','Prepare Proposal','Proposal Sent','Follow Up','Negotiation','Timeframe','No Response','Sale Lost') then
   event_kind='Deal updated'; event_detail=p_kind || ' · ' || event_detail;
 elsif p_action='contact' and p_kind in ('Call','Email','SMS','Meeting','Note') then
   event_kind=p_kind;
 else raise invalid_parameter_value;
 end if;
 select * into prior from yello_rep_private.sales_activity where event_id=p_event;
 if found then
   if (prior.author,prior.lead_id,prior.kind,prior.detail)=(auth.uid(),p_lead,event_kind,event_detail) then return 'saved'; end if;
   raise invalid_parameter_value;
 end if;
 if p_action='lead' then
   if l.lead_status='Qualified' or (l.lead_status,l.next_action) is distinct from (p_expected,p_previous) then return 'stale'; end if;
   update public.yello_rep_leads set lead_status=p_kind,next_action=btrim(p_detail) where lead_id=p_lead;
 elsif p_action='deal' then
   select * into d from yello_rep_private.sales_deals where lead_id=p_lead for update;
   if not found or d.revision::text is distinct from p_expected or exists(select from yello_rep_private.completed_sales where lead_id=p_lead) then return 'stale'; end if;
   update yello_rep_private.sales_deals set stage=p_kind,next_action=btrim(p_detail),revision=revision+1 where lead_id=p_lead;
 end if;
 if not yello_rep_private.has_unexpired_allocation_session() then raise insufficient_privilege; end if;
 insert into yello_rep_private.sales_activity(event_id,lead_id,author,author_name,kind,detail)
 values(p_event,p_lead,auth.uid(),actor_name,event_kind,event_detail);
 return 'saved';
end;
$$;
revoke all on function public.yello_sales_deals(text,integer),public.yello_sales_activity(text,integer),
 public.yello_sales_dashboard(),public.yello_sales_commissions(integer),public.yello_save_sales_work(uuid,text,text,text,text,text,text)
 from public,anon,authenticated;
grant execute on function public.yello_sales_deals(text,integer),public.yello_sales_activity(text,integer),
 public.yello_sales_dashboard(),public.yello_sales_commissions(integer),public.yello_save_sales_work(uuid,text,text,text,text,text,text)
 to authenticated;
notify pgrst,'reload schema';
commit;
