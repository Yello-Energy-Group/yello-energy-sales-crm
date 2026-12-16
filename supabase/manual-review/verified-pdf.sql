-- Test candidate only. Stage immutable snapshots privately from a trusted source.
begin;
set local lock_timeout='2s';
set local search_path=pg_catalog,pg_temp;
do $$begin
 if current_user<>'postgres' or (select system_identifier::text from pg_control_system()) is distinct from '7707768362984748398'
 or (select md5(replace(prosrc,chr(13),'')) from pg_proc where oid='public.yello_sales_prototype_session()'::regprocedure) is distinct from 'afb3d3c30e3a5362f1cf968ba0a22297'
 or (select md5(replace(prosrc,chr(13),'')) from pg_proc where oid='sales_intake.record_action(uuid,text)'::regprocedure) is distinct from 'ce1b3d5dd6b48e9b174584ceef1faa82'
 or exists(select from sales_intake.signed_submission)
 then raise exception 'Unexpected test target, version or existing intake';end if;
end$$;
-- Only stored Sales Prospect contract-column assets are eligible. A file
-- reference or a matching customer name cannot create a candidate.
create function sales_intake.stored_pdf(p_ref text,p_digest text)
returns boolean language sql stable security invoker set search_path='' as $$
 select count(*)=1 from wm_monday_history.crm_attachment_20261216 f
 join wm_monday_history.attachment_refs_20261216 a using(board_id,item_id,asset_id,column_id)
 where f.board_id='18440099980' and f.column_id='files_3'
 and f.item_id ~ '^[0-9]+$' and f.asset_id ~ '^[0-9]+$'
 and a.byte_size=f.byte_size and f.byte_size>0 and a.original_name ~* '[.]pdf$'
 and f.digest=p_digest and p_ref=f.board_id||'/'||f.item_id||'/'||f.asset_id
 and not exists(select from wm_monday_history.crm_attachment_20261216 other
 where other.digest=f.digest and (other.board_id,other.item_id)<>(f.board_id,f.item_id))
$$;
revoke all on function sales_intake.stored_pdf(text,text) from public,anon,authenticated,service_role;
create table sales_intake.pdf_candidate(
 id uuid primary key, sale_id text not null references sales_intake.sale,
 revision integer not null check(revision>0), rep uuid not null references auth.users,
 document_ref text not null unique check(btrim(document_ref)<>''),
 check(sales_intake.stored_pdf(document_ref,digest)),
 digest text not null unique check(digest ~ '^[0-9a-f]{64}$'),
 snapshot jsonb not null check(jsonb_typeof(snapshot)='object'),
 documents text[] not null, checks text[] not null, nmi text[] not null, finance text[] not null,
 expires timestamptz not null check(isfinite(expires)), unique(sale_id,revision),
 check(array_position(documents||checks||nmi||finance,null) is null),
 check(coalesce(jsonb_typeof(snapshot->'clientName')='string' and btrim(snapshot->>'clientName')<>''
   and jsonb_typeof(snapshot->'location')='string' and btrim(snapshot->>'location')<>''
   and jsonb_typeof(snapshot->'products')='array' and jsonb_array_length(snapshot->'products')>0
   and jsonb_typeof(snapshot->'priceCents')='number' and (snapshot->>'priceCents') ~ '^[0-9]{1,14}$',false)),
 check(snapshot - array['clientName','connectionType','extras','gridProvider','kind','location','nmi','ofpCents','outstanding','paymentMethod','priceCents','products','saleDate','signingRep','site','stcCents','systemType']='{}'::jsonb),
 check((snapshot->'outstanding') is not distinct from to_jsonb(documents||checks||nmi||finance))
);
create table sales_intake.pdf_attestation(
 submission uuid primary key references sales_intake.pdf_candidate,
 reviewer uuid not null references auth.users, session_id uuid not null,
 accepted_on date not null check(isfinite(accepted_on)), reviewed_at timestamptz not null default clock_timestamp(),
 confirmations jsonb not null, unique(submission,accepted_on),
 check(accepted_on<=(reviewed_at at time zone 'Australia/Sydney')::date)
);
create trigger preserve_pdf before update or delete on sales_intake.pdf_candidate for each row execute function sales_intake.immutable();
create trigger preserve_review before update or delete on sales_intake.pdf_attestation for each row execute function sales_intake.immutable();
alter table sales_intake.pdf_candidate enable row level security;
alter table sales_intake.pdf_attestation enable row level security;
revoke all on sales_intake.pdf_candidate,sales_intake.pdf_attestation from public,anon,authenticated,service_role;
-- A recorded business date never becomes a manufactured signing instant.
alter table sales_intake.signed_submission alter column signed_at drop not null,
 add column accepted_on date,
 add constraint exact_signing_precision check((signed_at is null)<>(accepted_on is null)),
 add foreign key(id,accepted_on) references sales_intake.pdf_attestation(submission,accepted_on);

create function public.yello_manual_pdf(p_lead text,p_client text,p_review jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare who jsonb; actor_id uuid; sid uuid; result jsonb; c sales_intake.pdf_candidate;
 prior integer; d date; required constant jsonb:='{"signature":true,"customerSite":true,"productsQuantities":true,"prices":true,"revisionAmendments":true}';
begin
 who:=public.yello_sales_prototype_session();
 actor_id:=(who->>'actor')::uuid; sid:=(who->>'session_id')::uuid;
 if actor_id is null or sid is null or actor_id is distinct from auth.uid()
 or auth.jwt()->>'role' is distinct from 'authenticated'
 or not coalesce((who->>'expires_at')::bigint>extract(epoch from clock_timestamp()),false)
 or not exists(select from auth.sessions h join auth.users u on h.user_id=u.id
 where h.id=sid and h.user_id=actor_id and u.deleted_at is null and u.email_confirmed_at is not null
 and (h.not_after is null or h.not_after>clock_timestamp()) and (u.banned_until is null or u.banned_until<=clock_timestamp()))
 then raise insufficient_privilege;end if;
 if p_review is null then
   select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'revision',p.revision,'sale',p.sale_id,
      'session',md5(sid::text||p.id::text),'snapshot',p.snapshot)),'[]'::jsonb) into result
   from sales_intake.pdf_candidate p join sales_intake.sale s using(sale_id)
   join sales_intake.assignment g on g.sale_id=p.sale_id and g.actor=p.rep
   where s.lead_id=p_lead and s.client_id=p_client and p.rep=actor_id
   and g.revoked is null and g.starts<=clock_timestamp() and g.expires>clock_timestamp()
   and p.expires>clock_timestamp() and sales_intake.stored_pdf(p.document_ref,p.digest)
   and not exists(select from sales_intake.signed_submission x where x.sale_id=p.sale_id and x.revision>=p.revision)
   and not exists(select from wm_endpoint.root w where w.sale_id=p.sale_id);
   return result;
 end if;
 select p.* into strict c from sales_intake.pdf_candidate p join sales_intake.sale s using(sale_id)
 join sales_intake.assignment g on g.sale_id=p.sale_id and g.actor=p.rep
 where p.id=(p_review->>'id')::uuid and p.rep=actor_id and s.lead_id=p_lead and s.client_id=p_client
 and g.starts<=clock_timestamp() and g.expires>clock_timestamp() and g.revoked is null
 for update of s for share of g;
 d:=(p_review->>'date')::date;
 if d is null or not isfinite(d) or d>(clock_timestamp() at time zone 'Australia/Sydney')::date
 or p_review is distinct from jsonb_build_object('id',c.id,'revision',c.revision,'session',md5(sid::text||c.id::text),
   'digest',c.digest,'date',to_char(d,'YYYY-MM-DD'),'checks',required)
 or c.expires<=clock_timestamp() or not sales_intake.stored_pdf(c.document_ref,c.digest)
 or exists(select from wm_endpoint.root where sale_id=c.sale_id)
 or exists(select from unnest(c.documents||c.checks||c.nmi||c.finance) x where btrim(x)='')
 or (select array_agg(k order by k collate "C") from jsonb_object_keys(c.snapshot) k) is distinct from
 array['clientName','connectionType','extras','gridProvider','kind','location','nmi','ofpCents','outstanding','paymentMethod','priceCents','products','saleDate','signingRep','site','stcCents','systemType']
 then raise insufficient_privilege;end if;
 select max(revision) into prior from sales_intake.signed_submission where sale_id=c.sale_id;
 if c.revision<>coalesce(prior,0)+1 or (prior is not null and not exists(
   select from sales_intake.signed_submission s join sales_intake.decision a on a.submission=s.id
   where s.sale_id=c.sale_id and s.revision=prior and a.action='return'))
 then raise insufficient_privilege;end if;
 insert into sales_intake.pdf_attestation(submission,reviewer,session_id,accepted_on,confirmations)
 values(c.id,actor_id,sid,d,required);
 insert into sales_intake.signed_submission(id,sale_id,revision,rep,signature_ref,accepted_on,contract_sha256,review_ref,
 snapshot,missing_documents,missing_checks,nmi_issues,finance_issues)
 values(c.id,c.sale_id,c.revision,c.rep,'manual-pdf:'||c.id,d,c.digest,'manual-review:'||c.id,
 c.snapshot,c.documents,c.checks,c.nmi,c.finance);
 return jsonb_build_object('saved',c.id);
end$$;
revoke all on function public.yello_manual_pdf(text,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.yello_manual_pdf(text,text,jsonb) to authenticated;
do $$begin
 if has_function_privilege('anon','public.yello_manual_pdf(text,text,jsonb)','execute')
 or has_table_privilege('authenticated','sales_intake.pdf_candidate','select')
 or has_table_privilege('authenticated','sales_intake.pdf_attestation','insert')
 then raise exception 'Unexpected browser permissions';end if;
end$$;
commit;
