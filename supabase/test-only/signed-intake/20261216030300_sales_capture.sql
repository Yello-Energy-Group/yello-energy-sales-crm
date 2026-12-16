begin;
set local lock_timeout='2s';
do $$begin if current_user<>'postgres' or (select system_identifier::text from pg_control_system()) is distinct from '7707768362984748398' or to_regclass('sales_intake.assignment') is null then raise exception 'Unexpected target';end if;end$$;
create function sales_intake.capture_verified(p_sale text,p_client text,p_lead text,p_submission uuid,p_revision integer,p_rep uuid,p_signature text,p_signed_at timestamptz,p_contract_hash text,p_review text,p_snapshot jsonb,p_documents text[],p_checks text[],p_nmi text[],p_finance text[])
returns uuid language plpgsql security invoker set search_path='' as $$
declare existing sales_intake.signed_submission; parent sales_intake.sale; last_revision integer;
begin
 if p_submission is null or p_revision is null or p_revision<1 or p_rep is null or p_signed_at is null or not isfinite(p_signed_at)
 or p_snapshot is null or jsonb_typeof(p_snapshot)<>'object' or p_documents is null or p_checks is null or p_nmi is null or p_finance is null
 or exists(select from unnest(p_documents||p_checks||p_nmi||p_finance) x where nullif(btrim(x),'') is null)
 or (select array_agg(k order by k collate "C") from jsonb_object_keys(p_snapshot) k) is distinct from array['clientName','connectionType','extras','gridProvider','kind','location','nmi','ofpCents','outstanding','paymentMethod','priceCents','products','saleDate','signingRep','site','stcCents','systemType']
 then raise exception 'Incomplete signed evidence';end if;
 insert into sales_intake.sale(sale_id,client_id,lead_id) values(p_sale,p_client,p_lead) on conflict(sale_id) do nothing;
 select * into strict parent from sales_intake.sale where sale_id=p_sale and client_id=p_client and lead_id=p_lead for update;
 select * into existing from sales_intake.signed_submission where sale_id=p_sale and revision=p_revision;
 if found then
  if (existing.id,existing.rep,existing.signature_ref,existing.signed_at,existing.contract_sha256,existing.review_ref,existing.snapshot,existing.missing_documents,existing.missing_checks,existing.nmi_issues,existing.finance_issues)
  is distinct from (p_submission,p_rep,p_signature,p_signed_at,p_contract_hash,p_review,p_snapshot,p_documents,p_checks,p_nmi,p_finance)
  then raise exception 'Signed revision conflict';end if;
  return existing.id;
 end if;
 select max(revision) into last_revision from sales_intake.signed_submission where sale_id=p_sale;
 if p_revision<>coalesce(last_revision,0)+1 or exists(select from wm_endpoint.root where sale_id=p_sale)
 or (last_revision is not null and not exists(select from sales_intake.signed_submission s join sales_intake.decision d on d.submission=s.id where s.sale_id=p_sale and s.revision=last_revision and d.action='return'))
 then raise exception 'Prior revision not returned or order already handed over';end if;
 insert into sales_intake.signed_submission(id,sale_id,revision,rep,signature_ref,signed_at,contract_sha256,review_ref,snapshot,missing_documents,missing_checks,nmi_issues,finance_issues)
 values(p_submission,p_sale,p_revision,p_rep,p_signature,p_signed_at,p_contract_hash,p_review,p_snapshot,p_documents,p_checks,p_nmi,p_finance);
 return p_submission;
end$$;
revoke all on function sales_intake.capture_verified(text,text,text,uuid,integer,uuid,text,timestamptz,text,text,jsonb,text[],text[],text[],text[]) from public,anon,authenticated,service_role;
commit;
