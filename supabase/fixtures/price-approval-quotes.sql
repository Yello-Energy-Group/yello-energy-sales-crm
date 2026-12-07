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
declare rep_a uuid; fixture record; stored yello_rep_private.price_approval_quotes;
begin
 select r.user_id into strict rep_a from public.yello_rep_memberships r join public.yello_rep_leads l on l.assigned_rep_id=r.user_id
 where l.lead_id='PL-TEST-001' and l.client_display_name='Test Client A' and r.display_name='Test Sales Rep A' and r.active;
 for fixture in select * from (values ('11111111-0000-4000-8000-000000000001'::uuid,'QA-PRICE-APPROVE'),
 ('11111111-0000-4000-8000-000000000002'::uuid,'QA-PRICE-RETURN')) f(id,deal) loop
 insert into yello_rep_private.price_approval_quotes(quote_id,lead_id,rep_id,deal_ref,system_description,pricing_version,selling_cents,protected_floor_cents)
 values(fixture.id,'PL-TEST-001',rep_a,fixture.deal,'Synthetic PV package','QA price review v1',1390000,1350000) on conflict do nothing;
 select * into strict stored from yello_rep_private.price_approval_quotes where quote_id=fixture.id;
 if (stored.lead_id,stored.rep_id,stored.deal_ref,stored.system_description,stored.pricing_version,stored.selling_cents,stored.protected_floor_cents)
 is distinct from ('PL-TEST-001'::text,rep_a,fixture.deal,'Synthetic PV package'::text,'QA price review v1'::text,1390000,1350000)
 then raise exception 'Quote fixture conflict'; end if;
 end loop;
end;
$$;
commit;
