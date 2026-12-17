-- Test preview only. A rep's manual file check is scoped to one immutable revision.
begin;
set local lock_timeout='2s';
set local search_path=pg_catalog,pg_temp;
do $$begin
 if current_user<>'postgres' or (select system_identifier::text from pg_control_system()) is distinct from '7707768362984748398'
 or (select md5(replace(prosrc,chr(13),'')) from pg_proc where oid='public.yello_upload_contract(text,text,text,text,jsonb,jsonb,integer)'::regprocedure) is distinct from 'f366ed8a4b2a3e4522dc1c86fabf5ef4'
 then raise exception 'Unexpected upload baseline'; end if;
end$$;
create table sales_intake.support_review(
 submission uuid not null references sales_intake.rep_contract deferrable initially deferred,
 label text not null check(label in ('PV Design','Meter Pic','Site Legend','Strata Approval')),
 actor uuid not null references auth.users,
 session_id uuid not null, reviewed_at timestamptz not null default clock_timestamp(),
 filename text not null, content bytea not null check(length(content) between 100 and 4194304),
 digest text generated always as (encode(sha256(content),'hex')) stored,
 primary key(submission,label), unique(submission,digest)
);
alter table sales_intake.support_review enable row level security;
revoke all on sales_intake.support_review from public,anon,authenticated,service_role;
create trigger keep_support_review before update or delete on sales_intake.support_review
 for each row execute function sales_intake.immutable();
create or replace function public.yello_upload_contract(p_sale text,p_lead text,p_client text,p_pdf text,p_fields jsonb,p_review jsonb,p_revision integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 a uuid:=auth.uid(); sid uuid; expiry timestamptz; i uuid:=gen_random_uuid(); b bytea; h text; k text;
 evidence jsonb:=coalesce(p_review->'evidence','{}'::jsonb);
 part jsonb; file_bytes bytea; fname text; total integer;
 docs text[]:=array['PV Design','Meter Pic','Site Legend'];
 checks text[]:=array['Sales checklist and deposit verification'];
 nmi text[]:='{}'; finance text[]:='{}'; snap jsonb; result jsonb;
begin
 p_review:=p_review-'evidence';
 if jsonb_typeof(evidence)<>'object' or octet_length(evidence::text)>5600000 then raise insufficient_privilege;end if;
 select g.expires into strict expiry from sales_intake.sale s join sales_intake.assignment g using(sale_id)
 join public.yello_rep_memberships m on m.user_id=g.actor and m.active
 where s.sale_id=p_sale and s.lead_id=p_lead and s.client_id=p_client and s.sale_id not like 'HIST-TEST-%'
 and g.actor=a and g.revoked is null and g.starts<=clock_timestamp() and g.expires>clock_timestamp()
 for update of s for share of g,m;
 sid:=(public.yello_sales_prototype_session()->>'session_id')::uuid;
 if sid is null or auth.jwt()->>'role' is distinct from 'authenticated'
 or p_revision is distinct from (select coalesce(max(revision),0)+1 from sales_intake.signed_submission where sale_id=p_sale)
 or exists(select from wm_endpoint.root where sale_id=p_sale)
 or p_pdf is null or length(p_pdf)>5592408 or p_fields is null or pg_column_size(p_fields)>32768
 or jsonb_typeof(p_fields)<>'object' or jsonb_typeof(p_review) is distinct from 'object'
 or p_review-array['checks','date']<>'{}'::jsonb then raise insufficient_privilege;end if;
 b:=decode(p_pdf,'base64'); h:=encode(sha256(b),'hex');
 if substring(b from 1 for 5)<>convert_to('%PDF-','UTF8')
 or encode(substring(b from greatest(1,length(b)-32)),'escape') !~ '%%EOF[[:space:]]*$'
 or exists(select from wm_monday_history.crm_attachment_20261216 where digest=h)
 then raise insufficient_privilege;end if;
 if (select array_agg(key order by key collate "C") from jsonb_object_keys(p_fields) key) is distinct from
 array['clientName','connectionType','extras','gridProvider','location','nmi','ofpCents','openItems','paymentMethod','priceCents','products','saleDate','signingRep','site','stcCents','strata','systemType']
 then raise insufficient_privilege;end if;
 foreach k in array array['clientName','connectionType','gridProvider','location','nmi','paymentMethod','saleDate','signingRep','site','strata','systemType'] loop
 if jsonb_typeof(p_fields->k) not in ('null','string') or btrim(p_fields->>k)='' or length(p_fields->>k)>300 then raise insufficient_privilege;end if;
 if p_fields->>k is null and k not in ('nmi','strata') then checks:=array_append(checks,'Verify '||k);end if;
 end loop;
 foreach k in array array['ofpCents','priceCents','stcCents'] loop
 if jsonb_typeof(p_fields->k) not in ('null','number') or p_fields->>k !~ '^[0-9]{1,14}$' then raise insufficient_privilege;end if;
 if p_fields->>k is null then checks:=array_append(checks,'Verify '||k);end if;
 end loop;
 if p_fields->>'saleDate'<>to_char((p_fields->>'saleDate')::date,'YYYY-MM-DD')
 or (p_fields->>'saleDate')::date>(clock_timestamp() at time zone 'Australia/Sydney')::date
 or p_fields->>'paymentMethod' not in ('Finance','Cash','Bank','Bank + Cash')
 or jsonb_typeof(p_fields->'extras')<>'array' or exists(select from jsonb_array_elements(p_fields->'extras') x where jsonb_typeof(x)<>'string' or btrim(x#>>'{}')='')
 or jsonb_typeof(p_fields->'products')<>'array' or exists(select from jsonb_array_elements(p_fields->'products') x
 where jsonb_typeof(x)<>'object' or not (x ?& array['group','name','quantity'])
 or x-array['group','name','quantity','capacity']<>'{}'::jsonb
 or exists(select from jsonb_each(x) where case when key='quantity' then jsonb_typeof(value)<>'number' or value::text !~ '^[1-9][0-9]{0,7}$'
 else jsonb_typeof(value)<>'string' or btrim(value#>>'{}')='' end))
 then raise insufficient_privilege;end if;
 if p_fields->>'strata'='Yes' then docs:=array_append(docs,'Strata Approval');
 elsif p_fields->>'strata' is distinct from 'No' then checks:=array_append(checks,'Confirm strata requirements');end if;
 if p_fields->>'paymentMethod'='Finance' then finance:=array['Check Lender','Finance Status Check','Finance approval'];end if;
 if p_fields->>'nmi' is null then nmi:=array['NMI not supplied'];else nmi:=array['Verify NMI'];end if;
 if jsonb_typeof(p_fields->'openItems')<>'array' or exists(select from jsonb_array_elements(p_fields->'openItems') x where jsonb_typeof(x)<>'string' or btrim(x#>>'{}')='' or length(x#>>'{}')>240) then raise insufficient_privilege;end if;
 checks:=checks||array(select jsonb_array_elements_text(p_fields->'openItems'));
 total:=length(b);
 for k,part in select key,value from jsonb_each(evidence) loop
   if not k=any(docs) or jsonb_typeof(part)<>'object'
     or not (part @> '{"verified":true}' and part ?& array['file','filename'])
     or part-array['verified','file','filename']<>'{}'::jsonb
     or jsonb_typeof(part->'filename')<>'string' or jsonb_typeof(part->'file')<>'string'
     then raise insufficient_privilege;end if;
   fname:=lower(part->>'filename');
   if length(fname)>240 or fname ~ '[[:cntrl:]/]' or position(chr(92) in fname)>0
     or position(lower(split_part(btrim(p_fields->>'clientName'),' ',1)) in fname)=0
     or position(case k when 'PV Design' then 'design' when 'Meter Pic' then 'meter' when 'Site Legend' then 'legend' else 'strata' end in fname)=0
     then raise insufficient_privilege;end if;
   file_bytes:=decode(part->>'file','base64');
   total:=total+length(file_bytes);
   if total>4194304 or file_bytes=b or not (
      (fname like '%.pdf' and substring(file_bytes from 1 for 5)=convert_to('%PDF-','UTF8')
       and encode(substring(file_bytes from greatest(1,length(file_bytes)-32)),'escape') ~ '%%EOF[[:space:]]*$')
      or (fname ~ '[.]jpe?g$' and substring(file_bytes from 1 for 3)=decode('ffd8ff','hex')
       and substring(file_bytes from length(file_bytes)-1)=decode('ffd9','hex'))
      or (fname like '%.png' and substring(file_bytes from 1 for 8)=decode('89504e470d0a1a0a','hex')
       and substring(file_bytes from length(file_bytes)-7)=decode('49454e44ae426082','hex')))
     then raise insufficient_privilege;end if;
   insert into sales_intake.support_review(submission,label,actor,session_id,filename,content)
     values(i,k,a,sid,part->>'filename',file_bytes);
   docs:=array_remove(docs,k);
 end loop;
 snap:=(p_fields-'strata'-'openItems')||jsonb_build_object('kind','Management Approval Submission','outstanding',docs||checks||nmi||finance);
 insert into sales_intake.rep_contract(id,actor,session_id,pdf) values(i,a,sid,b);
 insert into sales_intake.pdf_candidate values(i,p_sale,p_revision,a,'rep-upload:'||i,h,snap,docs,checks,nmi,finance,expiry);
 result:=public.yello_manual_pdf(p_lead,p_client,p_review||jsonb_build_object('id',i,'revision',p_revision,'session',md5(sid::text||i::text),'digest',h));
 if result->>'saved' is distinct from i::text or expiry<=clock_timestamp() then raise insufficient_privilege;end if;
 return result;
exception when others then raise exception 'Contract not saved' using errcode='42501';
end$$;
revoke all on function public.yello_upload_contract(text,text,text,text,jsonb,jsonb,integer) from public,anon,authenticated,service_role;
grant execute on function public.yello_upload_contract(text,text,text,text,jsonb,jsonb,integer) to authenticated;
commit;
