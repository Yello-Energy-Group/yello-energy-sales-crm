BEGIN;
SET LOCAL ROLE postgres;
SET LOCAL search_path = pg_catalog, pg_temp;

DO $$
DECLARE owner_oid oid := 'postgres'::regrole;
DECLARE marker_oid oid;
BEGIN
  IF current_database() <> 'postgres' THEN RAISE EXCEPTION 'Pilot database project does not match the marker'; END IF;
  SELECT c.oid INTO marker_oid
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'yello_lead_pilot_target' AND c.relname = 'project_marker' AND c.relkind = 'r';
  IF marker_oid IS NULL THEN RAISE EXCEPTION 'Pilot database project marker is missing or untrusted'; END IF;

  LOCK TABLE ONLY yello_lead_pilot_target.project_marker IN SHARE MODE;
  IF NOT EXISTS (
    SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE c.oid = marker_oid AND n.nspname = 'yello_lead_pilot_target' AND c.relname = 'project_marker'
      AND c.relowner = owner_oid AND n.nspowner = owner_oid AND c.relkind = 'r' AND c.relpersistence = 'p'
      AND NOT c.relrowsecurity AND NOT c.relforcerowsecurity
      AND NOT EXISTS (SELECT 1 FROM pg_inherits i WHERE marker_oid IN (i.inhrelid, i.inhparent))
      AND NOT EXISTS (
        SELECT 1 FROM aclexplode(n.nspacl) a WHERE a.grantee <> owner_oid AND a.privilege_type = 'CREATE'
      )
      AND NOT EXISTS (
        SELECT 1 FROM aclexplode(c.relacl) a WHERE a.grantee <> owner_oid
          AND a.privilege_type IN ('INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'TRIGGER')
      )
      AND EXISTS (
        SELECT 1 FROM pg_attribute p WHERE p.attrelid = c.oid AND p.attname = 'project_ref'
          AND p.atttypid = 'pg_catalog.text'::regtype AND p.attnotnull AND NOT p.attisdropped AND p.attgenerated = ''
          AND NOT EXISTS (
            SELECT 1 FROM aclexplode(p.attacl) a WHERE a.grantee <> owner_oid AND a.privilege_type IN ('INSERT', 'UPDATE')
          )
      )
  ) THEN RAISE EXCEPTION 'Pilot database project marker is missing or untrusted'; END IF;
  IF (SELECT count(*) = 1 AND bool_and(m.project_ref COLLATE pg_catalog."C" = 'bbkgwqoigmznxirztkii')
      FROM ONLY yello_lead_pilot_target.project_marker m) IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Pilot database project does not match the marker';
  END IF;
END;
$$;

LOCK TABLE yello_pilot_mcrm_0001_0002.sales, yello_pilot_mcrm_0001_0002.document_refs IN SHARE MODE;
DO $$
BEGIN
  IF EXISTS (
    WITH expected(relation, column_name, data_type, required) AS (VALUES
      ('sales', 'board_id', 'text', true), ('sales', 'item_id', 'text', true),
      ('sales', 'migration_ref', 'text', true), ('sales', 'source_status', 'text', true),
      ('sales', 'sales_date', 'date', true), ('sales', 'bill_amount', 'numeric', false),
      ('document_refs', 'item_id', 'text', true), ('document_refs', 'source_column', 'text', true),
      ('document_refs', 'asset_id', 'text', true), ('document_refs', 'byte_size', 'bigint', true)
    ), actual AS (
      SELECT t.relname::text, a.attname::text, format_type(a.atttypid, a.atttypmod), a.attnotnull
      FROM pg_class t JOIN pg_namespace n ON n.oid = t.relnamespace JOIN pg_attribute a ON a.attrelid = t.oid
      WHERE n.nspname = 'yello_pilot_mcrm_0001_0002' AND t.relname IN ('sales', 'document_refs')
        AND a.attnum > 0 AND NOT a.attisdropped
    )
    (SELECT * FROM expected EXCEPT ALL SELECT * FROM actual)
    UNION ALL (SELECT * FROM actual EXCEPT ALL SELECT * FROM expected)
  ) THEN RAISE EXCEPTION 'Pilot source schema mismatch'; END IF;
  IF EXISTS (
    WITH expected(relation, definition, validated) AS (VALUES
      ('sales', 'PRIMARY KEY (item_id)', true),
      ('sales', 'UNIQUE (migration_ref)', true),
      ('document_refs', 'PRIMARY KEY (item_id, source_column, asset_id)', true),
      ('document_refs', 'FOREIGN KEY (item_id) REFERENCES yello_pilot_mcrm_0001_0002.sales(item_id)', true),
      ('document_refs', 'CHECK ((byte_size > 0))', true)
    ), actual AS (
      SELECT t.relname::text, pg_get_constraintdef(c.oid), c.convalidated
      FROM pg_class t JOIN pg_namespace n ON n.oid = t.relnamespace JOIN pg_constraint c ON c.conrelid = t.oid
      WHERE n.nspname = 'yello_pilot_mcrm_0001_0002' AND t.relname IN ('sales', 'document_refs')
        AND c.contype IN ('p', 'u', 'f', 'c')
    )
    (SELECT * FROM expected EXCEPT ALL SELECT * FROM actual)
    UNION ALL (SELECT * FROM actual EXCEPT ALL SELECT * FROM expected)
  ) THEN RAISE EXCEPTION 'Pilot source constraints mismatch'; END IF;
  IF (SELECT count(*) FROM yello_pilot_mcrm_0001_0002.sales) <> 2 OR EXISTS (
    SELECT 1 FROM (VALUES ('13555686638', 'MCRM 0001', 6), ('13555762598', 'MCRM 0002', 17)) expected(item_id, migration_ref, documents)
    LEFT JOIN yello_pilot_mcrm_0001_0002.sales s ON s.item_id = expected.item_id
    WHERE s.board_id IS DISTINCT FROM '18440099980' OR s.migration_ref IS DISTINCT FROM expected.migration_ref
      OR s.source_status IS DISTINCT FROM 'Open' OR s.bill_amount IS NOT NULL OR s.sales_date IS NULL
      OR (SELECT count(*) FROM yello_pilot_mcrm_0001_0002.document_refs d WHERE d.item_id = expected.item_id) <> expected.documents
  ) OR (SELECT count(*) FROM yello_pilot_mcrm_0001_0002.document_refs) <> 23 THEN
    RAISE EXCEPTION 'Pilot source metadata mismatch';
  END IF;
END;
$$;

REVOKE ALL ON SCHEMA yello_pilot_mcrm_0001_0002 FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON ALL TABLES IN SCHEMA yello_pilot_mcrm_0001_0002 FROM PUBLIC, anon, authenticated, service_role;
ALTER TABLE yello_pilot_mcrm_0001_0002.sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE yello_pilot_mcrm_0001_0002.document_refs ENABLE ROW LEVEL SECURITY;

CREATE SCHEMA yello_lead_pilot AUTHORIZATION postgres;
REVOKE ALL ON SCHEMA yello_lead_pilot FROM PUBLIC, anon, authenticated, service_role;

CREATE DOMAIN yello_lead_pilot.lead_status AS text CHECK (
  VALUE IN ('New Lead', 'Working On It', 'Qualified', 'Nurture', 'Rejected')
);

CREATE TABLE yello_lead_pilot.members (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id),
  role text NOT NULL CHECK (role IN ('management', 'rep')),
  active boolean NOT NULL DEFAULT true,
  designated_rep boolean NOT NULL DEFAULT false CHECK (NOT designated_rep OR role = 'rep'),
  display_label text NOT NULL CHECK (length(btrim(display_label)) BETWEEN 1 AND 80)
);

CREATE TABLE yello_lead_pilot.baseline (
  board_id text NOT NULL CHECK (board_id = '18440099980'),
  item_id text NOT NULL CHECK (item_id IN ('13555686638', '13555762598')),
  migration_ref text NOT NULL UNIQUE,
  source_status text NOT NULL,
  sales_date date NOT NULL,
  bill_amount numeric,
  document_count integer NOT NULL,
  PRIMARY KEY (board_id, item_id)
);

CREATE TABLE yello_lead_pilot.runs (
  id uuid PRIMARY KEY,
  manager uuid NOT NULL REFERENCES yello_lead_pilot.members(user_id),
  rep_a uuid NOT NULL REFERENCES yello_lead_pilot.members(user_id),
  rep_b uuid NOT NULL REFERENCES yello_lead_pilot.members(user_id),
  started_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  restored_at timestamptz,
  CHECK (manager <> rep_a AND manager <> rep_b AND rep_a <> rep_b)
);

CREATE TABLE yello_lead_pilot.mapping_steps (
  run_id uuid NOT NULL REFERENCES yello_lead_pilot.runs(id),
  step_id uuid NOT NULL,
  payload jsonb NOT NULL,
  PRIMARY KEY (run_id, step_id)
);

CREATE TABLE yello_lead_pilot.events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  board_id text NOT NULL,
  item_id text NOT NULL,
  field text NOT NULL CHECK (field IN ('lead_status', 'lead_owner', 'lead_cost', 'checkpoint')),
  action text NOT NULL CHECK (action IN ('edit', 'mapping', 'restore')),
  actor_id uuid,
  happened_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  prior_value jsonb,
  actual_value jsonb,
  row_revision bigint NOT NULL CHECK (row_revision > 1),
  run_id uuid REFERENCES yello_lead_pilot.runs(id),
  FOREIGN KEY (board_id, item_id) REFERENCES yello_lead_pilot.baseline,
  UNIQUE (id, board_id, item_id, row_revision),
  UNIQUE (board_id, item_id, row_revision)
);

CREATE TABLE yello_lead_pilot.leads (
  board_id text NOT NULL,
  item_id text NOT NULL,
  revision bigint NOT NULL DEFAULT 1 CHECK (revision > 0),
  owner_id uuid REFERENCES yello_lead_pilot.members(user_id),
  lead_status yello_lead_pilot.lead_status,
  status_override boolean NOT NULL DEFAULT false,
  status_edit_event bigint,
  status_edit_revision bigint,
  mapped_status yello_lead_pilot.lead_status,
  mapped_run uuid,
  mapped_step uuid,
  PRIMARY KEY (board_id, item_id),
  FOREIGN KEY (board_id, item_id) REFERENCES yello_lead_pilot.baseline,
  FOREIGN KEY (mapped_run, mapped_step) REFERENCES yello_lead_pilot.mapping_steps MATCH FULL,
  FOREIGN KEY (status_edit_event, board_id, item_id, status_edit_revision)
    REFERENCES yello_lead_pilot.events (id, board_id, item_id, row_revision),
  CHECK (status_override = (status_edit_event IS NOT NULL)),
  CHECK ((status_edit_event IS NULL) = (status_edit_revision IS NULL)),
  CHECK (status_edit_revision <= revision),
  CHECK (status_override OR lead_status IS NOT DISTINCT FROM mapped_status)
);

CREATE TABLE yello_lead_pilot.costs (
  board_id text NOT NULL,
  item_id text NOT NULL,
  lead_cost numeric CHECK (lead_cost >= 0 AND lead_cost < 'Infinity'::numeric),
  PRIMARY KEY (board_id, item_id),
  FOREIGN KEY (board_id, item_id) REFERENCES yello_lead_pilot.leads ON DELETE CASCADE
);

CREATE TABLE yello_lead_pilot.checkpoints (
  run_id uuid NOT NULL REFERENCES yello_lead_pilot.runs(id),
  board_id text NOT NULL,
  item_id text NOT NULL,
  initial_revision bigint NOT NULL,
  expected_revision bigint NOT NULL CHECK (expected_revision >= initial_revision),
  owner_id uuid,
  lead_status yello_lead_pilot.lead_status,
  status_override boolean NOT NULL,
  status_edit_event bigint,
  status_edit_revision bigint,
  mapped_status yello_lead_pilot.lead_status,
  mapped_run uuid,
  mapped_step uuid,
  PRIMARY KEY (run_id, board_id, item_id),
  FOREIGN KEY (board_id, item_id) REFERENCES yello_lead_pilot.baseline,
  FOREIGN KEY (mapped_run, mapped_step) REFERENCES yello_lead_pilot.mapping_steps MATCH FULL,
  FOREIGN KEY (status_edit_event, board_id, item_id, status_edit_revision)
    REFERENCES yello_lead_pilot.events (id, board_id, item_id, row_revision)
);

CREATE TABLE yello_lead_pilot.mapping_results (
  run_id uuid NOT NULL,
  step_id uuid NOT NULL,
  board_id text NOT NULL,
  item_id text NOT NULL,
  field text NOT NULL DEFAULT 'lead_status' CHECK (field = 'lead_status'),
  row_revision bigint NOT NULL,
  conflict_id bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
  edit_event_id bigint,
  edit_revision bigint,
  prior_status yello_lead_pilot.lead_status,
  actual_status yello_lead_pilot.lead_status,
  proposed_status yello_lead_pilot.lead_status NOT NULL,
  PRIMARY KEY (run_id, step_id, board_id, item_id, field),
  FOREIGN KEY (run_id, step_id) REFERENCES yello_lead_pilot.mapping_steps,
  FOREIGN KEY (board_id, item_id) REFERENCES yello_lead_pilot.baseline,
  FOREIGN KEY (edit_event_id, board_id, item_id, edit_revision)
    REFERENCES yello_lead_pilot.events (id, board_id, item_id, row_revision),
  CHECK ((edit_event_id IS NULL) = (edit_revision IS NULL))
);

CREATE FUNCTION yello_lead_pilot.reject_history_change() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp AS $$
BEGIN
  RAISE EXCEPTION 'Pilot history is append-only';
END;
$$;

CREATE TRIGGER immutable_baseline BEFORE UPDATE OR DELETE OR TRUNCATE ON yello_lead_pilot.baseline
FOR EACH STATEMENT EXECUTE FUNCTION yello_lead_pilot.reject_history_change();
CREATE TRIGGER immutable_events BEFORE UPDATE OR DELETE OR TRUNCATE ON yello_lead_pilot.events
FOR EACH STATEMENT EXECUTE FUNCTION yello_lead_pilot.reject_history_change();
CREATE TRIGGER immutable_steps BEFORE UPDATE OR DELETE OR TRUNCATE ON yello_lead_pilot.mapping_steps
FOR EACH STATEMENT EXECUTE FUNCTION yello_lead_pilot.reject_history_change();
CREATE TRIGGER immutable_results BEFORE UPDATE OR DELETE OR TRUNCATE ON yello_lead_pilot.mapping_results
FOR EACH STATEMENT EXECUTE FUNCTION yello_lead_pilot.reject_history_change();

INSERT INTO yello_lead_pilot.baseline (board_id, item_id, migration_ref, source_status, sales_date, bill_amount, document_count)
SELECT s.board_id, s.item_id, s.migration_ref, s.source_status, s.sales_date, s.bill_amount,
       (SELECT count(*) FROM yello_pilot_mcrm_0001_0002.document_refs d WHERE d.item_id = s.item_id)::integer
FROM yello_pilot_mcrm_0001_0002.sales s;
INSERT INTO yello_lead_pilot.leads (board_id, item_id)
SELECT b.board_id, b.item_id FROM yello_lead_pilot.baseline b;

CREATE FUNCTION yello_lead_pilot.actor() RETURNS yello_lead_pilot.members
LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp AS $$
DECLARE member yello_lead_pilot.members;
BEGIN
  SELECT m.* INTO member FROM yello_lead_pilot.members m WHERE m.user_id = auth.uid() AND m.active FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Pilot access denied'; END IF;
  RETURN member;
END;
$$;

CREATE FUNCTION yello_lead_pilot.lock_run(p_run uuid) RETURNS yello_lead_pilot.runs
LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp AS $$
DECLARE run yello_lead_pilot.runs;
BEGIN
  SELECT r.* INTO run FROM yello_lead_pilot.runs r WHERE r.id = p_run FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Unknown pilot rehearsal'; END IF;
  RETURN run;
END;
$$;

CREATE FUNCTION yello_lead_pilot.lock_lead(p_item_id text, p_expected bigint, p_run uuid, p_actor uuid, p_role text)
RETURNS yello_lead_pilot.leads LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp AS $$
DECLARE lead yello_lead_pilot.leads;
DECLARE run yello_lead_pilot.runs;
BEGIN
  IF p_run IS NOT NULL THEN
    run := yello_lead_pilot.lock_run(p_run);
    IF run.restored_at IS NOT NULL OR (p_actor IS NOT NULL AND p_actor NOT IN (run.manager, run.rep_a, run.rep_b)) THEN
      RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Pilot rehearsal denied';
    END IF;
  END IF;
  SELECT l.* INTO lead FROM yello_lead_pilot.leads l
    WHERE l.board_id = '18440099980' AND l.item_id = p_item_id FOR UPDATE;
  IF NOT FOUND OR (p_role = 'rep' AND lead.owner_id IS DISTINCT FROM p_actor) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Pilot lead unavailable';
  END IF;
  IF lead.revision IS DISTINCT FROM p_expected OR (p_run IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM yello_lead_pilot.checkpoints c WHERE c.run_id = p_run AND c.board_id = lead.board_id
      AND c.item_id = lead.item_id AND c.expected_revision = lead.revision
  )) THEN
    RAISE EXCEPTION USING ERRCODE = 'PT409', MESSAGE = 'Pilot lead revision changed';
  END IF;
  RETURN lead;
END;
$$;

CREATE FUNCTION public.yello_pilot_role() RETURNS text
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
  SELECT (yello_lead_pilot.actor()).role;
$$;

CREATE FUNCTION public.yello_pilot_rep_leads(p_item_id text DEFAULT NULL)
RETURNS TABLE (item_id text, migration_ref text, source_status text, sales_date date, bill_amount text,
               document_count integer, lead_status text, revision text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE actor yello_lead_pilot.members := yello_lead_pilot.actor();
BEGIN
  IF actor.role <> 'rep' THEN RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Pilot access denied'; END IF;
  RETURN QUERY SELECT b.item_id, b.migration_ref, b.source_status, b.sales_date, b.bill_amount::text,
    b.document_count, l.lead_status::text, l.revision::text
  FROM yello_lead_pilot.leads l JOIN yello_lead_pilot.baseline b USING (board_id, item_id)
  WHERE l.owner_id = actor.user_id AND (p_item_id IS NULL OR l.item_id = p_item_id) ORDER BY b.migration_ref;
END;
$$;

CREATE FUNCTION public.yello_pilot_management_leads(p_item_id text DEFAULT NULL)
RETURNS TABLE (item_id text, migration_ref text, source_status text, sales_date date, bill_amount text,
               document_count integer, lead_status text, revision text, owner_id uuid, owner_label text, lead_cost text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE actor yello_lead_pilot.members := yello_lead_pilot.actor();
BEGIN
  IF actor.role <> 'management' THEN RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Pilot access denied'; END IF;
  RETURN QUERY SELECT b.item_id, b.migration_ref, b.source_status, b.sales_date, b.bill_amount::text,
    b.document_count, l.lead_status::text, l.revision::text, l.owner_id, m.display_label, c.lead_cost::text
  FROM yello_lead_pilot.leads l JOIN yello_lead_pilot.baseline b USING (board_id, item_id)
  LEFT JOIN yello_lead_pilot.members m ON m.user_id = l.owner_id
  LEFT JOIN yello_lead_pilot.costs c ON c.board_id = l.board_id AND c.item_id = l.item_id
  WHERE p_item_id IS NULL OR l.item_id = p_item_id ORDER BY b.migration_ref;
END;
$$;

CREATE FUNCTION public.yello_pilot_rep_choices() RETURNS TABLE (user_id uuid, display_label text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE actor yello_lead_pilot.members := yello_lead_pilot.actor();
BEGIN
  IF actor.role <> 'management' THEN RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Pilot access denied'; END IF;
  RETURN QUERY SELECT m.user_id, m.display_label FROM yello_lead_pilot.members m
    WHERE m.role = 'rep' AND m.active AND m.designated_rep ORDER BY m.display_label, m.user_id;
END;
$$;

CREATE FUNCTION public.yello_pilot_set_status(p_item_id text, p_expected bigint, p_status text, p_run uuid DEFAULT NULL)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE actor yello_lead_pilot.members := yello_lead_pilot.actor();
DECLARE lead yello_lead_pilot.leads;
DECLARE event_id bigint;
BEGIN
  IF (p_status IS NULL AND actor.role <> 'management') OR
     (p_status IS NOT NULL AND p_status NOT IN ('New Lead', 'Working On It', 'Nurture')) THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Pilot status denied';
  END IF;
  lead := yello_lead_pilot.lock_lead(p_item_id, p_expected, p_run, actor.user_id, actor.role);
  IF lead.lead_status IN ('Qualified', 'Rejected') THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Pilot status denied';
  END IF;
  INSERT INTO yello_lead_pilot.events (board_id, item_id, field, action, actor_id, prior_value, actual_value, row_revision, run_id)
  VALUES (lead.board_id, lead.item_id, 'lead_status', 'edit', actor.user_id, to_jsonb(lead.lead_status), to_jsonb(p_status), lead.revision + 1, p_run)
  RETURNING id INTO event_id;
  UPDATE yello_lead_pilot.leads SET revision = lead.revision + 1, lead_status = p_status, status_override = true,
    status_edit_event = event_id, status_edit_revision = lead.revision + 1 WHERE board_id = lead.board_id AND item_id = lead.item_id;
  UPDATE yello_lead_pilot.checkpoints SET expected_revision = lead.revision + 1
    WHERE run_id = p_run AND board_id = lead.board_id AND item_id = lead.item_id;
  RETURN (lead.revision + 1)::text;
END;
$$;

CREATE FUNCTION public.yello_pilot_set_owner(p_item_id text, p_expected bigint, p_owner uuid, p_run uuid DEFAULT NULL)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE actor yello_lead_pilot.members := yello_lead_pilot.actor();
DECLARE lead yello_lead_pilot.leads;
BEGIN
  IF actor.role <> 'management' THEN RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Pilot access denied'; END IF;
  IF p_owner IS NOT NULL THEN
    PERFORM 1 FROM yello_lead_pilot.members m WHERE m.user_id = p_owner AND m.active AND m.role = 'rep' AND m.designated_rep FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Pilot assignee unavailable'; END IF;
  END IF;
  lead := yello_lead_pilot.lock_lead(p_item_id, p_expected, p_run, actor.user_id, actor.role);
  IF p_run IS NOT NULL AND p_owner IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM yello_lead_pilot.runs r WHERE r.id = p_run AND p_owner IN (r.rep_a, r.rep_b)
  ) THEN RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'Pilot rehearsal assignee unavailable'; END IF;
  INSERT INTO yello_lead_pilot.events (board_id, item_id, field, action, actor_id, prior_value, actual_value, row_revision, run_id)
  VALUES (lead.board_id, lead.item_id, 'lead_owner', 'edit', actor.user_id, to_jsonb(lead.owner_id), to_jsonb(p_owner), lead.revision + 1, p_run);
  UPDATE yello_lead_pilot.leads SET revision = lead.revision + 1, owner_id = p_owner WHERE board_id = lead.board_id AND item_id = lead.item_id;
  UPDATE yello_lead_pilot.checkpoints SET expected_revision = lead.revision + 1
    WHERE run_id = p_run AND board_id = lead.board_id AND item_id = lead.item_id;
  RETURN (lead.revision + 1)::text;
END;
$$;

CREATE FUNCTION public.yello_pilot_set_cost(p_item_id text, p_expected bigint, p_cost numeric)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE actor yello_lead_pilot.members := yello_lead_pilot.actor();
DECLARE lead yello_lead_pilot.leads;
DECLARE prior numeric;
BEGIN
  IF actor.role <> 'management' THEN RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'Pilot access denied'; END IF;
  lead := yello_lead_pilot.lock_lead(p_item_id, p_expected, NULL, actor.user_id, actor.role);
  SELECT c.lead_cost INTO prior FROM yello_lead_pilot.costs c WHERE c.board_id = lead.board_id AND c.item_id = lead.item_id;
  INSERT INTO yello_lead_pilot.costs (board_id, item_id, lead_cost) VALUES (lead.board_id, lead.item_id, p_cost)
    ON CONFLICT (board_id, item_id) DO UPDATE SET lead_cost = EXCLUDED.lead_cost;
  INSERT INTO yello_lead_pilot.events (board_id, item_id, field, action, actor_id, prior_value, actual_value, row_revision)
  VALUES (lead.board_id, lead.item_id, 'lead_cost', 'edit', actor.user_id, to_jsonb(prior), to_jsonb(p_cost), lead.revision + 1);
  UPDATE yello_lead_pilot.leads SET revision = lead.revision + 1 WHERE board_id = lead.board_id AND item_id = lead.item_id;
  RETURN (lead.revision + 1)::text;
END;
$$;

CREATE FUNCTION yello_lead_pilot.begin_rehearsal(p_run uuid, p_manager uuid, p_rep_a uuid, p_rep_b uuid)
RETURNS jsonb LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp AS $$
BEGIN
  IF p_run IS NULL OR p_manager IS NULL OR p_rep_a IS NULL OR p_rep_b IS NULL OR p_rep_a = p_rep_b THEN
    RAISE EXCEPTION 'Required pilot rehearsal identities are missing';
  END IF;
  PERFORM 1 FROM yello_lead_pilot.members m WHERE m.user_id IN (p_manager, p_rep_a, p_rep_b) ORDER BY m.user_id FOR SHARE;
  IF NOT EXISTS (SELECT 1 FROM yello_lead_pilot.members m WHERE m.user_id = p_manager AND m.role = 'management' AND m.active)
     OR (SELECT count(*) FROM yello_lead_pilot.members m WHERE m.user_id IN (p_rep_a, p_rep_b) AND m.role = 'rep' AND m.active AND m.designated_rep) <> 2 THEN
    RAISE EXCEPTION 'Pilot rehearsal identities are not designated';
  END IF;
  PERFORM 1 FROM yello_lead_pilot.leads ORDER BY board_id, item_id FOR UPDATE;
  IF (SELECT count(*) FROM yello_lead_pilot.leads) <> 2 OR EXISTS (
    SELECT 1 FROM yello_lead_pilot.leads l WHERE l.owner_id IS NOT NULL AND l.owner_id NOT IN (p_rep_a, p_rep_b)
  ) THEN RAISE EXCEPTION 'Pilot rehearsal cannot change these assignments'; END IF;
  IF EXISTS (SELECT 1 FROM yello_lead_pilot.runs WHERE restored_at IS NULL) THEN
    RAISE EXCEPTION 'An existing pilot checkpoint requires resolution';
  END IF;
  INSERT INTO yello_lead_pilot.runs (id, manager, rep_a, rep_b) VALUES (p_run, p_manager, p_rep_a, p_rep_b);
  INSERT INTO yello_lead_pilot.checkpoints (run_id, board_id, item_id, initial_revision, expected_revision,
    owner_id, lead_status, status_override, status_edit_event, status_edit_revision, mapped_status, mapped_run, mapped_step)
  SELECT p_run, l.board_id, l.item_id, l.revision, l.revision, l.owner_id, l.lead_status, l.status_override,
    l.status_edit_event, l.status_edit_revision, l.mapped_status, l.mapped_run, l.mapped_step FROM yello_lead_pilot.leads l;
  RETURN (SELECT jsonb_object_agg(c.item_id, c.initial_revision::text) FROM yello_lead_pilot.checkpoints c WHERE c.run_id = p_run);
END;
$$;

CREATE FUNCTION yello_lead_pilot.mapping_result(p_run uuid, p_step uuid) RETURNS jsonb
LANGUAGE sql SET search_path = pg_catalog, pg_temp AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object('item_id', m.item_id, 'revision', m.row_revision::text,
    'conflict_id', CASE WHEN m.edit_event_id IS NOT NULL THEN m.conflict_id::text END) ORDER BY m.item_id), '[]'::jsonb)
  FROM yello_lead_pilot.mapping_results m WHERE m.run_id = p_run AND m.step_id = p_step;
$$;

CREATE FUNCTION yello_lead_pilot.apply_mapping(p_run uuid, p_step uuid, p_changes jsonb) RETURNS jsonb
LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp AS $$
DECLARE run yello_lead_pilot.runs := yello_lead_pilot.lock_run(p_run);
DECLARE lead yello_lead_pilot.leads;
DECLARE change jsonb;
DECLARE previous jsonb;
DECLARE proposed yello_lead_pilot.lead_status;
BEGIN
  IF p_step IS NULL OR jsonb_typeof(p_changes) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Invalid pilot mapping'; END IF;
  IF jsonb_array_length(p_changes) NOT BETWEEN 1 AND 2 OR
     (SELECT count(DISTINCT e.value->>'item_id') FROM jsonb_array_elements(p_changes) e) <> jsonb_array_length(p_changes) THEN
    RAISE EXCEPTION 'Invalid pilot mapping batch';
  END IF;
  FOR change IN SELECT value FROM jsonb_array_elements(p_changes) LOOP
    IF jsonb_typeof(change) IS DISTINCT FROM 'object' OR change->>'board_id' IS DISTINCT FROM '18440099980'
       OR coalesce(change->>'item_id', '') NOT IN ('13555686638', '13555762598')
       OR coalesce(change->>'status', '') NOT IN ('New Lead', 'Working On It', 'Nurture')
       OR coalesce(change->>'expected_revision', '') !~ '^[1-9][0-9]{0,18}$'
       OR change IS DISTINCT FROM jsonb_build_object('board_id', change->>'board_id', 'item_id', change->>'item_id',
                                                  'status', change->>'status', 'expected_revision', change->>'expected_revision') THEN
      RAISE EXCEPTION 'Invalid pilot mapping row';
    END IF;
  END LOOP;
  SELECT m.payload INTO previous FROM yello_lead_pilot.mapping_steps m WHERE m.run_id = p_run AND m.step_id = p_step;
  IF FOUND THEN
    IF previous IS DISTINCT FROM p_changes THEN RAISE EXCEPTION 'Pilot mapping step payload changed'; END IF;
    RETURN yello_lead_pilot.mapping_result(p_run, p_step);
  END IF;
  IF run.restored_at IS NOT NULL THEN RAISE EXCEPTION 'Pilot rehearsal is closed'; END IF;
  INSERT INTO yello_lead_pilot.mapping_steps VALUES (p_run, p_step, p_changes);
  FOR change IN SELECT value FROM jsonb_array_elements(p_changes) ORDER BY value->>'item_id' LOOP
    lead := yello_lead_pilot.lock_lead(change->>'item_id', (change->>'expected_revision')::bigint, p_run, NULL, NULL);
    proposed := change->>'status';
    IF lead.lead_status IN ('Qualified', 'Rejected') THEN RAISE EXCEPTION 'Pilot status denied'; END IF;
    IF lead.status_override AND lead.lead_status IS DISTINCT FROM proposed THEN
      INSERT INTO yello_lead_pilot.mapping_results (run_id, step_id, board_id, item_id, row_revision,
        edit_event_id, edit_revision, prior_status, actual_status, proposed_status)
      VALUES (p_run, p_step, lead.board_id, lead.item_id, lead.revision, lead.status_edit_event,
        lead.status_edit_revision, lead.mapped_status, lead.lead_status, proposed);
    ELSE
      INSERT INTO yello_lead_pilot.events (board_id, item_id, field, action, prior_value, actual_value, row_revision, run_id)
      VALUES (lead.board_id, lead.item_id, 'lead_status', 'mapping', to_jsonb(lead.lead_status), to_jsonb(proposed), lead.revision + 1, p_run);
      UPDATE yello_lead_pilot.leads SET revision = lead.revision + 1, lead_status = proposed, mapped_status = proposed,
        mapped_run = p_run, mapped_step = p_step WHERE board_id = lead.board_id AND item_id = lead.item_id;
      UPDATE yello_lead_pilot.checkpoints SET expected_revision = lead.revision + 1
        WHERE run_id = p_run AND board_id = lead.board_id AND item_id = lead.item_id;
      INSERT INTO yello_lead_pilot.mapping_results (run_id, step_id, board_id, item_id, row_revision, prior_status, actual_status, proposed_status)
      VALUES (p_run, p_step, lead.board_id, lead.item_id, lead.revision + 1, lead.mapped_status, lead.lead_status, proposed);
    END IF;
  END LOOP;
  RETURN yello_lead_pilot.mapping_result(p_run, p_step);
END;
$$;

CREATE FUNCTION yello_lead_pilot.restore_rehearsal(p_run uuid, p_first_revision bigint, p_second_revision bigint)
RETURNS jsonb LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp AS $$
DECLARE run yello_lead_pilot.runs := yello_lead_pilot.lock_run(p_run);
DECLARE checkpoint yello_lead_pilot.checkpoints;
DECLARE lead yello_lead_pilot.leads;
DECLARE result jsonb := '{}'::jsonb;
BEGIN
  IF run.restored_at IS NOT NULL THEN RAISE EXCEPTION 'Pilot rehearsal is closed'; END IF;
  IF (SELECT count(*) FROM yello_lead_pilot.checkpoints c WHERE c.run_id = p_run) <> 2 THEN
    RAISE EXCEPTION 'Pilot checkpoint is incomplete';
  END IF;
  FOR checkpoint IN SELECT c.* FROM yello_lead_pilot.checkpoints c WHERE c.run_id = p_run ORDER BY c.board_id, c.item_id LOOP
    lead := yello_lead_pilot.lock_lead(checkpoint.item_id,
      CASE checkpoint.item_id WHEN '13555686638' THEN p_first_revision ELSE p_second_revision END, p_run, NULL, NULL);
    IF checkpoint.status_override AND NOT EXISTS (
      SELECT 1 FROM yello_lead_pilot.events e WHERE e.id = checkpoint.status_edit_event AND e.board_id = checkpoint.board_id
        AND e.item_id = checkpoint.item_id AND e.row_revision = checkpoint.status_edit_revision AND e.field = 'lead_status'
        AND e.action = 'edit' AND e.actual_value IS NOT DISTINCT FROM to_jsonb(checkpoint.lead_status)
    ) THEN RAISE EXCEPTION 'Pilot status origin is unavailable'; END IF;
    INSERT INTO yello_lead_pilot.events (board_id, item_id, field, action, prior_value, actual_value, row_revision, run_id)
    VALUES (lead.board_id, lead.item_id, 'checkpoint', 'restore',
      jsonb_build_object('owner', lead.owner_id, 'status', lead.lead_status),
      jsonb_build_object('owner', checkpoint.owner_id, 'status', checkpoint.lead_status), lead.revision + 1, p_run);
    UPDATE yello_lead_pilot.leads SET revision = lead.revision + 1, owner_id = checkpoint.owner_id,
      lead_status = checkpoint.lead_status, status_override = checkpoint.status_override,
      status_edit_event = checkpoint.status_edit_event, status_edit_revision = checkpoint.status_edit_revision,
      mapped_status = checkpoint.mapped_status, mapped_run = checkpoint.mapped_run, mapped_step = checkpoint.mapped_step
    WHERE board_id = lead.board_id AND item_id = lead.item_id;
    result := result || jsonb_build_object(lead.item_id, (lead.revision + 1)::text);
  END LOOP;
  UPDATE yello_lead_pilot.runs SET restored_at = clock_timestamp() WHERE id = p_run;
  RETURN result;
END;
$$;

DO $$
DECLARE table_name name;
BEGIN
  FOR table_name IN SELECT tablename FROM pg_tables WHERE schemaname = 'yello_lead_pilot' LOOP
    EXECUTE format('ALTER TABLE yello_lead_pilot.%I ENABLE ROW LEVEL SECURITY', table_name);
  END LOOP;
END;
$$;

REVOKE ALL ON ALL TABLES IN SCHEMA yello_lead_pilot FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA yello_lead_pilot FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA yello_lead_pilot FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON DOMAIN yello_lead_pilot.lead_status FROM PUBLIC, anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA yello_lead_pilot REVOKE ALL ON TABLES FROM anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA yello_lead_pilot REVOKE ALL ON FUNCTIONS FROM anon, authenticated, service_role;

REVOKE ALL ON FUNCTION public.yello_pilot_role(), public.yello_pilot_rep_leads(text), public.yello_pilot_management_leads(text),
  public.yello_pilot_rep_choices(), public.yello_pilot_set_status(text, bigint, text, uuid),
  public.yello_pilot_set_owner(text, bigint, uuid, uuid), public.yello_pilot_set_cost(text, bigint, numeric)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.yello_pilot_role(), public.yello_pilot_rep_leads(text), public.yello_pilot_management_leads(text),
  public.yello_pilot_rep_choices(), public.yello_pilot_set_status(text, bigint, text, uuid),
  public.yello_pilot_set_owner(text, bigint, uuid, uuid), public.yello_pilot_set_cost(text, bigint, numeric) TO authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
