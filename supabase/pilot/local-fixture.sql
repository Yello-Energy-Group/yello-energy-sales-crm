\set ON_ERROR_STOP on
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'postgres') THEN
    CREATE ROLE postgres SUPERUSER;
  END IF;
END;
$$;
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN BYPASSRLS;
SET ROLE postgres;
CREATE SCHEMA auth;
CREATE TABLE auth.users (id uuid PRIMARY KEY);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$;
CREATE SCHEMA yello_pilot_mcrm_0001_0002;
CREATE TABLE yello_pilot_mcrm_0001_0002.sales (
  board_id text NOT NULL, item_id text PRIMARY KEY, migration_ref text UNIQUE NOT NULL,
  source_status text NOT NULL, sales_date date NOT NULL, bill_amount numeric
);
CREATE TABLE yello_pilot_mcrm_0001_0002.document_refs (
  item_id text NOT NULL REFERENCES yello_pilot_mcrm_0001_0002.sales(item_id),
  source_column text NOT NULL, asset_id text NOT NULL, byte_size bigint NOT NULL CHECK (byte_size > 0),
  PRIMARY KEY (item_id, source_column, asset_id)
);
INSERT INTO yello_pilot_mcrm_0001_0002.sales VALUES
  ('18440099980', '13555686638', 'MCRM 0001', 'Open', DATE '2026-01-05', NULL),
  ('18440099980', '13555762598', 'MCRM 0002', 'Open', DATE '2026-05-05', NULL);
INSERT INTO yello_pilot_mcrm_0001_0002.document_refs
SELECT item_id, 'files_1', n::text, n * 100
FROM (VALUES ('13555686638', 6), ('13555762598', 17)) s(item_id, amount)
CROSS JOIN LATERAL generate_series(1, amount) n;
-- Simulate Supabase's default public-function grants and an inherited source read grant.
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;
GRANT USAGE ON SCHEMA yello_pilot_mcrm_0001_0002 TO authenticated;
GRANT SELECT ON ALL TABLES IN SCHEMA yello_pilot_mcrm_0001_0002 TO authenticated;
