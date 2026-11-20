#!/bin/sh
set -eu

migration=supabase/migrations/202611190001_lead_pilot.sql
manifest=$(mktemp)
migration_output=$(mktemp)
trap 'rm -f "$manifest" "$migration_output"' EXIT

expect_migration_failure() {
  expected=$1
  if psql -X -q -v ON_ERROR_STOP=1 -f "$migration" >"$migration_output" 2>&1; then
    echo "Migration unexpectedly passed. Expected error: $expected" >&2
    exit 1
  fi
  if ! grep -Fq "$expected" "$migration_output"; then
    cat "$migration_output" >&2
    exit 1
  fi
}

check_source_untouched() {
  untouched=$(psql -X -qAt -v ON_ERROR_STOP=1 -c "SELECT to_regnamespace('yello_lead_pilot') IS NULL
    AND has_table_privilege('authenticated', 'yello_pilot_mcrm_0001_0002.sales', 'SELECT')
    AND (SELECT NOT relrowsecurity FROM pg_class WHERE oid = 'yello_pilot_mcrm_0001_0002.sales'::regclass)
    AND (SELECT count(*) = 2 AND bool_and(bill_amount IS NULL) FROM yello_pilot_mcrm_0001_0002.sales)")
  [ "$untouched" = t ]
}

psql -X -q -v ON_ERROR_STOP=1 -f supabase/pilot/local-fixture.sql
python3 - "$manifest" <<'PY'
import sys
from pathlib import Path
rows = ['item_id\tsource_column\tasset_id\tbyte_size']
for item, count in [('13555686638', 6), ('13555762598', 17)]:
    rows.extend(f'{item}\tfiles_1\t{asset}\t{asset * 100}' for asset in range(1, count + 1))
Path(sys.argv[1]).write_text('\n'.join(rows) + '\n')
PY
python3 scripts/pilot/verify-document-manifest.py "$manifest"
psql -X -q -v ON_ERROR_STOP=1 -c "UPDATE yello_pilot_mcrm_0001_0002.document_refs SET asset_id = '999999' WHERE item_id = '13555686638' AND asset_id = '1'"
if python3 scripts/pilot/verify-document-manifest.py "$manifest"; then
  echo 'A same-count document substitution unexpectedly passed' >&2
  exit 1
fi
psql -X -q -v ON_ERROR_STOP=1 -c "UPDATE yello_pilot_mcrm_0001_0002.document_refs SET asset_id = '1' WHERE item_id = '13555686638' AND asset_id = '999999'"
# A complete copy of the staging data and caller settings cannot establish the target.
export PGOPTIONS='-c yello.pilot_project_ref=bbkgwqoigmznxirztkii'
expect_migration_failure 'Pilot database project marker is missing or untrusted'
check_source_untouched

psql -X -q -v ON_ERROR_STOP=1 -f supabase/pilot/bootstrap-project-marker.sql
psql -X -q -v ON_ERROR_STOP=1 -c "UPDATE yello_lead_pilot_target.project_marker SET project_ref = 'wrong-project'"
expect_migration_failure 'Pilot database project does not match the marker'
check_source_untouched
psql -X -q -v ON_ERROR_STOP=1 -c "UPDATE yello_lead_pilot_target.project_marker SET project_ref = 'bbkgwqoigmznxirztkii'"
unset PGOPTIONS
psql -X -q -v ON_ERROR_STOP=1 -c "INSERT INTO yello_lead_pilot_target.project_marker VALUES ('extra-project')"
expect_migration_failure 'Pilot database project does not match the marker'
check_source_untouched
psql -X -q -v ON_ERROR_STOP=1 -c "DELETE FROM yello_lead_pilot_target.project_marker WHERE project_ref = 'extra-project'"

psql -X -q -v ON_ERROR_STOP=1 -c 'ALTER TABLE yello_lead_pilot_target.project_marker OWNER TO authenticated'
expect_migration_failure 'Pilot database project marker is missing or untrusted'
check_source_untouched
psql -X -q -v ON_ERROR_STOP=1 -c 'ALTER TABLE yello_lead_pilot_target.project_marker OWNER TO postgres'
psql -X -q -v ON_ERROR_STOP=1 -c 'ALTER SCHEMA yello_lead_pilot_target OWNER TO authenticated'
expect_migration_failure 'Pilot database project marker is missing or untrusted'
check_source_untouched
psql -X -q -v ON_ERROR_STOP=1 -c 'ALTER SCHEMA yello_lead_pilot_target OWNER TO postgres'
psql -X -q -v ON_ERROR_STOP=1 -c 'GRANT CREATE ON SCHEMA yello_lead_pilot_target TO authenticated'
expect_migration_failure 'Pilot database project marker is missing or untrusted'
check_source_untouched
psql -X -q -v ON_ERROR_STOP=1 -c 'REVOKE CREATE ON SCHEMA yello_lead_pilot_target FROM authenticated'
psql -X -q -v ON_ERROR_STOP=1 -c 'GRANT UPDATE (project_ref) ON yello_lead_pilot_target.project_marker TO authenticated'
expect_migration_failure 'Pilot database project marker is missing or untrusted'
check_source_untouched
psql -X -q -v ON_ERROR_STOP=1 -c 'REVOKE UPDATE (project_ref) ON yello_lead_pilot_target.project_marker FROM authenticated'
psql -X -q -v ON_ERROR_STOP=1 -c 'GRANT DELETE ON yello_lead_pilot_target.project_marker TO authenticated'
expect_migration_failure 'Pilot database project marker is missing or untrusted'
check_source_untouched
psql -X -q -v ON_ERROR_STOP=1 -c 'REVOKE DELETE ON yello_lead_pilot_target.project_marker FROM authenticated'

psql -X -q -v ON_ERROR_STOP=1 -c "INSERT INTO yello_pilot_mcrm_0001_0002.sales VALUES ('18440099980', '13555999999', 'Not in pilot', 'Open', '2026-02-01', NULL)"
expect_migration_failure 'Pilot source metadata mismatch'
psql -X -q -v ON_ERROR_STOP=1 -c "DELETE FROM yello_pilot_mcrm_0001_0002.sales WHERE item_id = '13555999999'"
psql -X -q -v ON_ERROR_STOP=1 -c 'ALTER TABLE yello_pilot_mcrm_0001_0002.document_refs DROP CONSTRAINT document_refs_byte_size_check'
expect_migration_failure 'Pilot source constraints mismatch'
psql -X -q -v ON_ERROR_STOP=1 -c 'ALTER TABLE yello_pilot_mcrm_0001_0002.document_refs ADD CONSTRAINT document_refs_byte_size_check CHECK (byte_size > 0)'
psql -X -q -v ON_ERROR_STOP=1 -f "$migration"
psql -X -q -v ON_ERROR_STOP=1 -f supabase/pilot/local-acceptance.sql
python3 scripts/pilot/verify-document-manifest.py "$manifest"
