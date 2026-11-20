\set ON_ERROR_STOP on
BEGIN;
SET LOCAL ROLE postgres;

CREATE FUNCTION pg_temp.check_result(ok boolean, label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF ok IS DISTINCT FROM true THEN RAISE EXCEPTION 'Assertion failed: %', label; END IF;
END;
$$;
CREATE FUNCTION pg_temp.expect_failure(command text, code text, label text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE command;
  EXCEPTION WHEN OTHERS THEN
    IF SQLSTATE = code THEN RETURN; END IF;
    RAISE EXCEPTION '%: expected %, received % (%)', label, code, SQLSTATE, SQLERRM;
  END;
  RAISE EXCEPTION 'Unexpected success: %', label;
END;
$$;
CREATE FUNCTION pg_temp.mapping(item text, revision bigint, status text) RETURNS jsonb LANGUAGE sql AS $$
  SELECT jsonb_build_object('board_id', '18440099980', 'item_id', item, 'expected_revision', revision::text, 'status', status);
$$;
CREATE FUNCTION pg_temp.actor(id text) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claim.sub', id, true);
$$;

INSERT INTO auth.users SELECT ('10000000-0000-0000-0000-00000000000' || n)::uuid FROM generate_series(1, 5) n;
INSERT INTO yello_lead_pilot.members VALUES
  ('10000000-0000-0000-0000-000000000001', 'management', true, false, 'Pilot Manager'),
  ('10000000-0000-0000-0000-000000000002', 'rep', true, true, 'Pilot Rep A'),
  ('10000000-0000-0000-0000-000000000003', 'rep', true, true, 'Pilot Rep B'),
  ('10000000-0000-0000-0000-000000000004', 'rep', false, true, 'Revoked Rep');

SET LOCAL ROLE anon;
SELECT pg_temp.expect_failure('SELECT public.yello_pilot_role()', '42501', 'anonymous RPC');
SELECT pg_temp.expect_failure('SELECT * FROM yello_lead_pilot.leads', '42501', 'anonymous backing table');
SET LOCAL ROLE service_role;
SELECT pg_temp.expect_failure('SELECT public.yello_pilot_role()', '42501', 'non-user RPC');
SELECT pg_temp.expect_failure('SELECT * FROM yello_pilot_mcrm_0001_0002.document_refs', '42501', 'service role private source');
SELECT pg_temp.expect_failure('SELECT * FROM yello_lead_pilot_target.project_marker', '42501', 'service role private target marker');
SET LOCAL ROLE authenticated;
SELECT pg_temp.expect_failure('SELECT public.yello_pilot_role()', '42501', 'missing claims');
SELECT pg_temp.actor('10000000-0000-0000-0000-000000000005');
SELECT pg_temp.expect_failure('SELECT * FROM public.yello_pilot_rep_leads()', '42501', 'unmapped actor');
SELECT pg_temp.actor('10000000-0000-0000-0000-000000000004');
SELECT pg_temp.expect_failure('SELECT * FROM public.yello_pilot_rep_leads()', '42501', 'revoked actor');
SELECT pg_temp.actor('10000000-0000-0000-0000-000000000001');
SELECT pg_temp.check_result(public.yello_pilot_role() = 'management', 'manager role');
SELECT pg_temp.check_result((SELECT array_agg(migration_ref ORDER BY migration_ref) = ARRAY['MCRM 0001', 'MCRM 0002']
  AND array_agg(document_count ORDER BY migration_ref) = ARRAY[6,17] AND bool_and(bill_amount IS NULL AND lead_cost IS NULL
  AND owner_id IS NULL AND lead_status IS NULL AND source_status = 'Open' AND revision = '1') FROM public.yello_pilot_management_leads()), 'manager seed');
SELECT pg_temp.check_result((SELECT count(*) = 2 AND bool_and((SELECT count(*) FROM jsonb_object_keys(to_jsonb(r))) = 2)
  FROM public.yello_pilot_rep_choices() r), 'designated roster only');
SELECT pg_temp.expect_failure('SELECT * FROM yello_pilot_mcrm_0001_0002.document_refs', '42501', 'private source');
SELECT pg_temp.expect_failure('UPDATE yello_lead_pilot_target.project_marker SET project_ref = NULL', '42501', 'direct target marker write');
SELECT pg_temp.expect_failure('UPDATE yello_lead_pilot.leads SET owner_id = NULL', '42501', 'direct database write');
SELECT pg_temp.expect_failure('SELECT * FROM yello_lead_pilot.members', '42501', 'private members');
SELECT pg_temp.expect_failure('SELECT * FROM yello_lead_pilot.costs', '42501', 'private cost');
SELECT pg_temp.expect_failure('SELECT * FROM yello_lead_pilot.events', '42501', 'private events');
SELECT pg_temp.expect_failure('SELECT yello_lead_pilot.begin_rehearsal(NULL, NULL, NULL, NULL)', '42501', 'private run');
SELECT pg_temp.expect_failure($$SELECT public.yello_pilot_set_owner('13555686638', 1, '10000000-0000-0000-0000-000000000004')$$, '22023', 'inactive assignee');
SELECT pg_temp.expect_failure($$SELECT public.yello_pilot_set_cost('13555686638', 1, 'NaN')$$, '23514', 'non-finite cost denied');
SELECT pg_temp.check_result(public.yello_pilot_set_cost('13555686638', 1, 0) = '2', 'zero cost');
SELECT pg_temp.check_result((SELECT lead_cost = '0' AND bill_amount IS NULL FROM public.yello_pilot_management_leads('13555686638')), 'zero differs from null');
SELECT pg_temp.check_result(public.yello_pilot_set_cost('13555686638', 2, NULL) = '3', 'clear cost');
SELECT pg_temp.expect_failure($$SELECT public.yello_pilot_set_cost('13555686638', 2, 25)$$, 'PT409', 'stale cost');
SELECT pg_temp.check_result(public.yello_pilot_set_owner('13555762598', 1, '10000000-0000-0000-0000-000000000003') = '2', 'initial non-null second owner');

SELECT pg_temp.actor('10000000-0000-0000-0000-000000000002');
SELECT pg_temp.check_result((SELECT count(*) = 0 FROM public.yello_pilot_rep_leads()), 'unassigned and other rep hidden');
SELECT pg_temp.expect_failure('SELECT * FROM public.yello_pilot_management_leads()', '42501', 'rep management read');
SELECT pg_temp.expect_failure('SELECT * FROM public.yello_pilot_rep_choices()', '42501', 'rep roster');
SELECT pg_temp.expect_failure($$SELECT public.yello_pilot_set_cost('13555686638', 3, 50)$$, '42501', 'rep cost');
SELECT pg_temp.expect_failure($$SELECT public.yello_pilot_set_owner('13555686638', 3, NULL)$$, '42501', 'rep owner');
SELECT pg_temp.expect_failure($$SELECT public.yello_pilot_set_status('13555762598', 2, 'Working On It')$$, '42501', 'wrong rep edit');

SET LOCAL ROLE postgres;
SAVEPOINT terminal_fixtures;
UPDATE yello_lead_pilot.leads SET lead_status = CASE item_id WHEN '13555686638' THEN 'Qualified' ELSE 'Rejected' END,
  mapped_status = CASE item_id WHEN '13555686638' THEN 'Qualified' ELSE 'Rejected' END,
  owner_id = '10000000-0000-0000-0000-000000000002';
SET LOCAL ROLE authenticated;
SELECT pg_temp.actor('10000000-0000-0000-0000-000000000002');
SELECT pg_temp.expect_failure($$SELECT public.yello_pilot_set_status('13555686638', 3, 'Working On It')$$, '22023', 'rep cannot reopen Qualified');
SELECT pg_temp.expect_failure($$SELECT public.yello_pilot_set_status('13555762598', 2, 'Working On It')$$, '22023', 'rep cannot reopen Rejected');
SELECT pg_temp.expect_failure($$SELECT public.yello_pilot_set_status('13555686638', 3, 'Qualified')$$, '22023', 'rep cannot qualify');
SELECT pg_temp.expect_failure($$SELECT public.yello_pilot_set_status('13555686638', 3, 'Rejected')$$, '22023', 'rep cannot reject');
SELECT pg_temp.actor('10000000-0000-0000-0000-000000000001');
SELECT pg_temp.expect_failure($$SELECT public.yello_pilot_set_status('13555686638', 3, NULL)$$, '22023', 'manager cannot clear Qualified');
SELECT pg_temp.expect_failure($$SELECT public.yello_pilot_set_status('13555762598', 2, NULL)$$, '22023', 'manager cannot clear Rejected');
SELECT pg_temp.expect_failure($$SELECT public.yello_pilot_set_status('13555686638', 3, 'Qualified')$$, '22023', 'manager cannot qualify');
SELECT pg_temp.expect_failure($$SELECT public.yello_pilot_set_status('13555686638', 3, 'Rejected')$$, '22023', 'manager cannot reject');
SELECT pg_temp.check_result((SELECT array_agg(lead_status ORDER BY item_id) = ARRAY['Qualified', 'Rejected']
  AND array_agg(revision ORDER BY item_id) = ARRAY['3','2'] AND bool_and(source_status = 'Open' AND bill_amount IS NULL)
  FROM public.yello_pilot_management_leads()), 'terminal values and revisions preserved');
SET LOCAL ROLE postgres;
SELECT pg_temp.check_result((SELECT count(*) = 3 FROM yello_lead_pilot.events), 'terminal attempts leave no audit');
ROLLBACK TO SAVEPOINT terminal_fixtures;

-- A historical mapper baseline exists before the manual edit captured by each rehearsal.
INSERT INTO yello_lead_pilot.runs (id, manager, rep_a, rep_b, restored_at) VALUES
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001',
   '10000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000003', clock_timestamp());
INSERT INTO yello_lead_pilot.mapping_steps VALUES
  ('20000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000002',
   jsonb_build_array(pg_temp.mapping('13555686638', 3, 'New Lead')));
INSERT INTO yello_lead_pilot.events (board_id, item_id, field, action, actual_value, row_revision, run_id) VALUES
  ('18440099980', '13555686638', 'lead_status', 'mapping', '"New Lead"', 4, '20000000-0000-0000-0000-000000000001');
UPDATE yello_lead_pilot.leads SET revision = 4, lead_status = 'New Lead', mapped_status = 'New Lead',
  mapped_run = '20000000-0000-0000-0000-000000000001', mapped_step = '20000000-0000-0000-0000-000000000002'
  WHERE item_id = '13555686638';
SET LOCAL ROLE authenticated;
SELECT pg_temp.actor('10000000-0000-0000-0000-000000000001');
SELECT pg_temp.expect_failure($$SELECT public.yello_pilot_set_status('13555686638', 4, 'Open')$$, '22023', 'raw status is not operational');
SELECT pg_temp.expect_failure($$SELECT public.yello_pilot_set_status('13555686638', 4, 'Qualified')$$, '22023', 'terminal proposal rejected for manager');
SELECT pg_temp.expect_failure($$SELECT public.yello_pilot_set_status('13555686638', 4, 'Rejected')$$, '22023', 'terminal proposal rejected for manager');
SELECT pg_temp.check_result(public.yello_pilot_set_status('13555686638', 4, 'Working On It') = '5', 'pre-existing manual override');
SET LOCAL ROLE postgres;

DO $$
DECLARE manager constant uuid := '10000000-0000-0000-0000-000000000001';
DECLARE rep_a constant uuid := '10000000-0000-0000-0000-000000000002';
DECLARE rep_b constant uuid := '10000000-0000-0000-0000-000000000003';
DECLARE first_item constant text := '13555686638';
DECLARE second_item constant text := '13555762598';
DECLARE run uuid;
DECLARE step uuid;
DECLARE correction uuid;
DECLARE payload jsonb;
DECLARE failure jsonb;
DECLARE restored jsonb;
DECLARE first_revision bigint := 5;
DECLARE second_revision bigint := 2;
DECLARE initial_first jsonb;
DECLARE initial_second jsonb;
DECLARE original_event bigint;
DECLARE manual_event bigint;
DECLARE records integer;
BEGIN
  SELECT to_jsonb(l) - 'revision', l.status_edit_event INTO initial_first, original_event FROM yello_lead_pilot.leads l WHERE item_id = first_item;
  SELECT to_jsonb(l) - 'revision' INTO initial_second FROM yello_lead_pilot.leads l WHERE item_id = second_item;
  FOR counter IN 1..2 LOOP
    run := gen_random_uuid(); step := gen_random_uuid(); correction := gen_random_uuid();
    PERFORM pg_temp.check_result(yello_lead_pilot.begin_rehearsal(run, manager, rep_a, rep_b) =
      jsonb_build_object(first_item, first_revision::text, second_item, second_revision::text), 'snapshot both revisions');
    PERFORM pg_temp.expect_failure(format('SELECT yello_lead_pilot.begin_rehearsal(%L,%L,%L,%L)', run, manager, rep_a, rep_b), 'P0001', 'reused run');
    PERFORM pg_temp.check_result((SELECT count(*) = 0 FROM yello_lead_pilot.mapping_results m WHERE m.run_id = run AND m.edit_event_id IS NOT NULL), 'fresh conflict history');
    payload := jsonb_build_array(pg_temp.mapping(first_item, first_revision, 'Working On It'), pg_temp.mapping('13555999999', 1, 'New Lead'));
    PERFORM pg_temp.expect_failure(format('SELECT yello_lead_pilot.apply_mapping(%L,%L,%L)', run, step, payload), 'P0001', 'same-board third item rejected atomically');
    PERFORM pg_temp.check_result((SELECT count(*) = 0 FROM yello_lead_pilot.mapping_steps m WHERE m.run_id = run), 'no partial import');
    FOREACH payload IN ARRAY ARRAY[
      jsonb_build_array(pg_temp.mapping(first_item, first_revision, 'Qualified')),
      jsonb_build_array(pg_temp.mapping(first_item, first_revision, 'Rejected')),
      jsonb_build_array(pg_temp.mapping(first_item, first_revision, 'Open')),
      jsonb_build_array(pg_temp.mapping(first_item, first_revision, NULL))
    ] LOOP
      PERFORM pg_temp.expect_failure(format('SELECT yello_lead_pilot.apply_mapping(%L,%L,%L)', run, step, payload), 'P0001', 'mapping proposal outside pilot domain');
    END LOOP;
    PERFORM pg_temp.check_result(yello_lead_pilot.apply_mapping(run, step,
      jsonb_build_array(pg_temp.mapping(first_item, first_revision, 'Working On It'))) -> 0 ->> 'conflict_id' IS NULL, 'initial mapping applied');
    first_revision := first_revision + 1;

    SET LOCAL ROLE authenticated;
    PERFORM pg_temp.actor(manager::text);
    second_revision := public.yello_pilot_set_owner(second_item, second_revision, NULL, run)::bigint;
    second_revision := public.yello_pilot_set_owner(second_item, second_revision, rep_b, run)::bigint;
    first_revision := public.yello_pilot_set_owner(first_item, first_revision, rep_a, run)::bigint;
    PERFORM pg_temp.actor(rep_a::text);
    PERFORM pg_temp.check_result((SELECT count(*) = 1 AND min(item_id) = first_item AND bool_and(bill_amount IS NULL
      AND document_count = 6 AND ARRAY(SELECT jsonb_object_keys(to_jsonb(r)) ORDER BY 1) =
        ARRAY['bill_amount','document_count','item_id','lead_status','migration_ref','revision','sales_date','source_status'])
      FROM public.yello_pilot_rep_leads() r), 'exact scoped rep columns and one owned lead');
    PERFORM pg_temp.check_result((SELECT count(*) = 0 FROM public.yello_pilot_rep_leads(second_item)), 'other-rep detail hidden');
    PERFORM pg_temp.expect_failure(format('SELECT public.yello_pilot_set_status(%L,%s,%L,%L)', second_item, second_revision, 'Nurture', run), '42501', 'other-owner direct RPC');
    PERFORM pg_temp.expect_failure(format('SELECT public.yello_pilot_set_status(%L,%s,NULL,%L)', first_item, first_revision, run), '22023', 'rep cannot clear');
    PERFORM pg_temp.expect_failure(format('SELECT public.yello_pilot_set_status(%L,%s,%L,%L)', first_item, first_revision, 'Open', run), '22023', 'raw status rejected for rep');
    PERFORM pg_temp.expect_failure(format('SELECT public.yello_pilot_set_status(%L,%s,%L,%L)', first_item, first_revision, 'Qualified', run), '22023', 'qualification rejected for rep');
    PERFORM pg_temp.expect_failure(format('SELECT public.yello_pilot_set_status(%L,%s,%L,%L)', first_item, first_revision, 'Rejected', run), '22023', 'rejection rejected for rep');
    first_revision := public.yello_pilot_set_status(first_item, first_revision, 'Nurture', run)::bigint;
    PERFORM pg_temp.expect_failure(format('SELECT public.yello_pilot_set_status(%L,%s,%L,%L)', first_item, first_revision - 1, 'New Lead', run), 'PT409', 'stale rep edit');
    PERFORM pg_temp.check_result((SELECT lead_status = 'Nurture' AND revision = first_revision::text FROM public.yello_pilot_rep_leads(first_item)), 'edit seen on independent read');
    SET LOCAL ROLE postgres;
    SELECT l.status_edit_event INTO manual_event FROM yello_lead_pilot.leads l WHERE item_id = first_item;
    payload := jsonb_build_array(pg_temp.mapping(first_item, first_revision, 'New Lead'));
    failure := yello_lead_pilot.apply_mapping(run, correction, payload);
    PERFORM pg_temp.check_result(failure -> 0 ->> 'conflict_id' IS NOT NULL AND failure -> 0 ->> 'revision' = first_revision::text, 'mapping conflict registered');
    PERFORM pg_temp.check_result(yello_lead_pilot.apply_mapping(run, correction, payload) = failure, 'replay returns same conflict');
    PERFORM pg_temp.expect_failure(format('SELECT yello_lead_pilot.apply_mapping(%L,%L,%L)', run, correction,
      jsonb_build_array(pg_temp.mapping(first_item, first_revision, 'Working On It'))), 'P0001', 'step ID payload immutable');
    PERFORM pg_temp.check_result((SELECT count(*) = 1 AND bool_and(m.edit_event_id = manual_event AND m.edit_revision = first_revision
      AND m.prior_status = 'Working On It' AND m.actual_status = 'Nurture' AND m.proposed_status = 'New Lead'
      AND e.actor_id = rep_a AND e.action = 'edit' AND e.field = 'lead_status' AND e.run_id = m.run_id
      AND e.prior_value = to_jsonb(m.prior_status) AND e.actual_value = to_jsonb(m.actual_status))
      FROM yello_lead_pilot.mapping_results m JOIN yello_lead_pilot.events e ON e.id = m.edit_event_id
      WHERE m.run_id = run), 'conflict has exact provenance');
    SET LOCAL ROLE authenticated;
    PERFORM pg_temp.actor(manager::text);
    PERFORM pg_temp.check_result((SELECT count(*) = 2 AND bool_and(CASE item_id WHEN first_item THEN revision = first_revision::text AND lead_status = 'Nurture'
      ELSE revision = second_revision::text AND lead_status IS NULL END) FROM public.yello_pilot_management_leads()), 'manager independently reconciles both rows');
    first_revision := public.yello_pilot_set_owner(first_item, first_revision, rep_b, run)::bigint;
    PERFORM pg_temp.actor(rep_a::text);
    PERFORM pg_temp.check_result((SELECT count(*) = 0 FROM public.yello_pilot_rep_leads()), 'same rep immediately loses list on reassignment');
    PERFORM pg_temp.check_result((SELECT count(*) = 0 FROM public.yello_pilot_rep_leads(first_item)), 'same rep immediately loses detail on reassignment');
    PERFORM pg_temp.expect_failure(format('SELECT public.yello_pilot_set_status(%L,%s,%L,%L)', first_item, first_revision, 'Nurture', run), '42501', 'same rep immediately loses write on reassignment');
    PERFORM pg_temp.actor(manager::text);
    first_revision := public.yello_pilot_set_owner(first_item, first_revision, rep_a, run)::bigint;
    first_revision := public.yello_pilot_set_owner(first_item, first_revision, NULL, run)::bigint;
    PERFORM pg_temp.actor(rep_a::text);
    PERFORM pg_temp.check_result((SELECT count(*) = 0 FROM public.yello_pilot_rep_leads()), 'same rep immediately loses list on unassignment');
    PERFORM pg_temp.check_result((SELECT count(*) = 0 FROM public.yello_pilot_rep_leads(first_item)), 'same rep immediately loses detail on unassignment');
    PERFORM pg_temp.expect_failure(format('SELECT public.yello_pilot_set_status(%L,%s,%L,%L)', first_item, first_revision, 'Nurture', run), '42501', 'same rep immediately loses write on unassignment');
    SET LOCAL ROLE postgres;
    restored := yello_lead_pilot.restore_rehearsal(run, first_revision, second_revision);
    first_revision := first_revision + 1;
    second_revision := second_revision + 1;
    PERFORM pg_temp.check_result(restored = jsonb_build_object(first_item, first_revision::text, second_item, second_revision::text), 'restore advances both revisions');
    PERFORM pg_temp.check_result((SELECT (to_jsonb(l) - 'revision') = initial_first FROM yello_lead_pilot.leads l WHERE item_id = first_item), 'first row semantic checkpoint exact');
    PERFORM pg_temp.check_result((SELECT (to_jsonb(l) - 'revision') = initial_second FROM yello_lead_pilot.leads l WHERE item_id = second_item), 'second row existing rep restored');
    PERFORM pg_temp.expect_failure(format('SELECT yello_lead_pilot.begin_rehearsal(%L,%L,%L,%L)', run, manager, rep_a, rep_b), '23505', 'closed run ID cannot be reused');
  END LOOP;
  PERFORM pg_temp.check_result((SELECT count(DISTINCT run_id) = 2 AND count(DISTINCT conflict_id) = 2
    FROM yello_lead_pilot.mapping_results WHERE edit_event_id IS NOT NULL), 'two distinct immutable histories');

  run := gen_random_uuid(); step := gen_random_uuid(); correction := gen_random_uuid();
  PERFORM yello_lead_pilot.begin_rehearsal(run, manager, rep_a, rep_b);
  payload := jsonb_build_array(pg_temp.mapping(first_item, first_revision, 'Nurture'), pg_temp.mapping(second_item, second_revision, 'New Lead'));
  PERFORM yello_lead_pilot.apply_mapping(run, step, payload);
  PERFORM pg_temp.check_result((SELECT edit_event_id = original_event AND edit_revision = 5 AND prior_status = 'New Lead' AND actual_status = 'Working On It'
    FROM yello_lead_pilot.mapping_results m WHERE m.run_id = run AND m.step_id = step AND m.item_id = first_item), 'later correction references original manual audit');
  second_revision := second_revision + 1;
  PERFORM pg_temp.check_result((SELECT lead_status = 'New Lead' AND revision = second_revision AND NOT status_override
    FROM yello_lead_pilot.leads WHERE item_id = second_item), 'clean mapping after restore');
  SET LOCAL ROLE authenticated;
  PERFORM pg_temp.actor(manager::text);
  first_revision := public.yello_pilot_set_status(first_item, first_revision, NULL, run)::bigint;
  SET LOCAL ROLE postgres;
  payload := jsonb_build_array(pg_temp.mapping(first_item, first_revision, 'New Lead'));
  failure := yello_lead_pilot.apply_mapping(run, correction, payload);
  PERFORM pg_temp.check_result(failure -> 0 ->> 'conflict_id' IS NOT NULL AND yello_lead_pilot.apply_mapping(run, correction, payload) = failure, 'explicit NULL survives correction and replay');
  PERFORM pg_temp.check_result((SELECT lead_status IS NULL AND revision = first_revision AND status_override FROM yello_lead_pilot.leads WHERE item_id = first_item), 'explicit NULL provenance separate from seed');
  PERFORM yello_lead_pilot.restore_rehearsal(run, first_revision, second_revision);
  first_revision := first_revision + 1;
  second_revision := second_revision + 1;

  run := gen_random_uuid(); step := gen_random_uuid();
  PERFORM yello_lead_pilot.begin_rehearsal(run, manager, rep_a, rep_b);
  BEGIN
    DELETE FROM yello_lead_pilot.leads WHERE item_id = second_item;
    payload := jsonb_build_array(pg_temp.mapping(second_item, second_revision, 'New Lead'));
    PERFORM pg_temp.expect_failure(format('SELECT yello_lead_pilot.apply_mapping(%L,%L,%L)', run, step, payload), '42501', 'deleted row never revived');
    PERFORM pg_temp.check_result((SELECT count(*) = 1 FROM yello_lead_pilot.leads), 'deleted row stays absent');
    RAISE EXCEPTION SQLSTATE 'ZX001';
  EXCEPTION WHEN SQLSTATE 'ZX001' THEN NULL;
  END;
  SET LOCAL ROLE authenticated;
  PERFORM pg_temp.actor(manager::text);
  PERFORM public.yello_pilot_set_status(second_item, second_revision, 'Nurture');
  SET LOCAL ROLE postgres;
  PERFORM pg_temp.expect_failure(format('SELECT yello_lead_pilot.restore_rehearsal(%L,%s,%s)', run, first_revision, second_revision + 1), 'PT409', 'intervening untracked edit stops restore even with its revision');
  PERFORM pg_temp.check_result((SELECT count(*) = 2 FROM yello_lead_pilot.checkpoints c WHERE c.run_id = run), 'checkpoint retained for owner review');
  PERFORM pg_temp.check_result((SELECT revision = first_revision AND (to_jsonb(l) - 'revision') = initial_first
    FROM yello_lead_pilot.leads l WHERE item_id = first_item), 'stale second row rolls back any first-row restore');
  PERFORM pg_temp.check_result((SELECT revision = second_revision + 1 AND lead_status = 'Nurture'
    FROM yello_lead_pilot.leads WHERE item_id = second_item), 'intervening change preserved');
  PERFORM pg_temp.expect_failure('DELETE FROM yello_lead_pilot.events', 'P0001', 'audit immutable');
  PERFORM pg_temp.expect_failure('TRUNCATE yello_lead_pilot.mapping_results', 'P0001', 'conflicts immutable');
  PERFORM pg_temp.check_result((SELECT count(*) = 2 AND bool_and(source_status = 'Open' AND bill_amount IS NULL)
    FROM yello_lead_pilot.baseline), 'raw source values remain unchanged');
END;
$$;

ROLLBACK;
DO $$
BEGIN
  IF (SELECT count(*) FROM yello_lead_pilot.members) <> 0 OR (SELECT count(*) FROM yello_lead_pilot.events) <> 0 THEN
    RAISE EXCEPTION 'Unexpected retained fixture';
  END IF;
END;
$$;
\echo PostgreSQL pilot acceptance passed and rolled back.
