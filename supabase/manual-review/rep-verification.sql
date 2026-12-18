-- Test project only. Caller supplies evidence, never the routing decision.
begin;
set local lock_timeout='2s';
set local search_path=pg_catalog,pg_temp;
do $upgrade$
declare src text; target regprocedure:='public.yello_upload_contract(text,text,text,text,jsonb,jsonb,integer)'::regprocedure;
begin
 if current_user<>'postgres' or (select system_identifier::text from pg_control_system()) is distinct from '7707768362984748398'
 or (select encode(sha256(convert_to(replace(prosrc,chr(13),''),'UTF8')),'hex') from pg_proc where oid=target) is distinct from '131dd9c505c1fb4a1624c337887f40f44d3d98eb3b320c1de23a19a2eb64dc8e'
 or (select encode(sha256(convert_to(replace(prosrc,chr(13),''),'UTF8')),'hex') from pg_proc where oid='public.yello_manual_pdf(text,text,jsonb)'::regprocedure) is distinct from 'f9b3869385deff0fa6480bc99f815d4fb0b1a5ca06f16018569d88d7d4334c33'
 then raise exception 'Unexpected test baseline';end if;
 create table sales_intake.rep_verification(
 submission uuid primary key references sales_intake.signed_submission,
 actor uuid not null references auth.users, session_id uuid not null,
 digest text not null, deposit_cents bigint check(deposit_cents>=0), nmi_source text,
 verified_items jsonb not null, recorded_at timestamptz not null default clock_timestamp());
 alter table sales_intake.rep_verification enable row level security;
 revoke all on sales_intake.rep_verification from public,anon,authenticated,service_role;
 create trigger preserve_rep_verification before update or delete on sales_intake.rep_verification
 for each row execute function sales_intake.immutable();
 src:=replace(pg_get_functiondef(target),chr(13),'');
 src:=replace(src,'evidence jsonb:=',$body$
 review_data jsonb:=p_review->'verification'; deposit bigint; source_label text;
 required_items constant text[]:=array['Site Type',
 'Preferred Name',
 'Legal Name',
 'Contact 1',
 'Contact 2 or confirmed absent',
 'Email 1',
 'Email 2 or confirmed absent',
 'Location',
 'Suburb',
 'Postcode',
 'Bill Amount',
 'Commercial details if applicable (company, trading name, industry, position and ABN)',
 'System Type',
 'Connection Type',
 'Building Type',
 'Strata Managed',
 'Phase Type',
 'Roof Type',
 'Height',
 'Site Visit',
 'Remote Site Visit',
 'Visit notes or confirmed not required',
 'Grid Provider',
 'Retailer Name',
 'Meter Number',
 'Pole Number if applicable',
 'Lot/DP Number if applicable',
 'System type and all signed product rows',
 'Panel quantity, size, model and brand if sold',
 'Battery quantity, size, model and brand if sold',
 'Each inverter size, type, quantity, brand, model and phase if sold',
 'Racking system, rail and kit quantities and brand if sold',
 'Cabinet size, quantity, model and brand if sold',
 'EV charger size, quantity, model and brand if sold',
 'Total Price',
 'STC Value',
 'Discount Applied',
 'Deposit Checked',
 'OFP Price',
 'OFP Balance',
 'Total Extras',
 'Extras Included / Discount',
 'Extra Balance',
 'Final OFP Balance',
 'OFP Pay Mode',
 'Payment Notes',
 'Site Instructions / Rep Advice',
 'All applicable details agree across the contract and supporting files'];
 evidence jsonb:=$body$);
 src:=replace(src,$old$p_review:=p_review-'evidence';$old$,$body$p_review:=p_review-'evidence'-'verification';$body$);
 src:=replace(src,$old$checks text[]:=array['Sales checklist and deposit verification'];$old$,$body$checks text[]:='{}';$body$);
 src:=replace(src,$old$snap:=(p_fields-'strata'-'openItems')||jsonb_build_object('kind','Management Approval Submission','outstanding',docs||checks||nmi||finance);$old$,$body$
 if review_data is null then
   checks:=array_append(checks,'Sales checklist and deposit verification');
 else
   if jsonb_typeof(review_data) is distinct from 'object' or review_data-array['depositCents','nmiSource','items']<>'{}'::jsonb
    or jsonb_typeof(review_data->'items') is distinct from 'object' or (review_data->'items')-required_items<>'{}'::jsonb
    or exists(select from jsonb_each(review_data->'items') where jsonb_typeof(value)<>'boolean')
    or jsonb_typeof(review_data->'depositCents') not in ('null','number')
    or review_data->>'depositCents' !~ '^[0-9]{1,14}$'
    or review_data->>'nmiSource' not in ('Signed Contract','PV Design','Meter Pic','Site Legend')
   then raise insufficient_privilege;end if;
   deposit:=(review_data->>'depositCents')::bigint;
   source_label:=review_data->>'nmiSource';
   foreach k in array required_items loop
     if review_data->'items'->k is distinct from 'true'::jsonb then checks:=array_append(checks,k);end if;
   end loop;
   if deposit is null then checks:=array_append(checks,'Deposit amount not supplied');
   elsif deposit>(p_fields->>'priceCents')::bigint then checks:=array_append(checks,'Deposit exceeds signed total');end if;
   -- Match the Sales Client Profile provider hints, without deriving a missing provider.
   if p_fields->>'nmi' ~ '^[0-9]{9,}$' and translate(p_fields->>'nmi',left(p_fields->>'nmi',1),'')<>''
    and lower(btrim(p_fields->>'gridProvider'))=(case left(p_fields->>'nmi',3)
      when '431' then 'endeavour' when '410' then 'ausgrid' when '400' then 'essential' when '420' then 'essential'
      else lower(btrim(p_fields->>'gridProvider')) end)
    and (source_label='Signed Contract' or exists(select from sales_intake.support_review sr where sr.submission=i and sr.label=source_label and sr.actor=a and sr.session_id=sid))
    then nmi:='{}';end if;
 end if;
 snap:=(p_fields-'strata'-'openItems')||jsonb_build_object('kind',case when cardinality(docs||checks||nmi||finance)=0 then 'Approved Submission' else 'Management Approval Submission' end,'outstanding',docs||checks||nmi||finance);
$body$);
 src:=replace(src,'return result;', $body$
 if review_data is not null then
   insert into sales_intake.rep_verification(submission,actor,session_id,digest,deposit_cents,nmi_source,verified_items)
   values(i,a,sid,h,deposit,source_label,review_data->'items');
 end if;
 return result;$body$);
 if position('required_items constant' in src)=0 or position('cardinality(docs' in src)=0 or position('insert into sales_intake.rep_verification' in src)=0 then raise exception 'Hook mismatch';end if;
 execute src;
end$upgrade$;
commit;
