#!/bin/sh
set -eu

migration=supabase/migrations/202611190001_lead_pilot.sql
# Each invocation owns its cluster. Credentials and connection settings are scoped to it.
bootstrap=${1:-postgres}
transport=${2:---socket}
case "$bootstrap" in postgres|pilot_owner) ;; *) echo 'Unsupported fixture bootstrap role' >&2; exit 1 ;; esac
case "$transport" in --socket|--loopback) ;; *) echo 'Choose --socket or --loopback' >&2; exit 1 ;; esac
cluster=$(mktemp -d /tmp/yello-pilot.XXXXXXXX)
data=$cluster/data
manifest=$cluster/manifest
migration_output=$cluster/migration-output
cleanup() {
  if [ -f "$data/postmaster.pid" ]; then pg_ctl -D "$data" -m immediate -w stop >/dev/null; fi
  rm -rf -- "$cluster"
}
trap cleanup EXIT
port=5432
db_host=$cluster/socket
mkdir -m 700 "$db_host"
server_options="-c listen_addresses='' -c unix_socket_directories='$db_host'"
if [ "$transport" = --loopback ]; then
  db_host=127.0.0.1
  port=$(python3 -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1", 0)); print(s.getsockname()[1])')
  server_options="-c listen_addresses=127.0.0.1 -c unix_socket_directories=''"
fi
# SCRAM also keeps loopback clients outside the fixture from authenticating.
umask 077
python3 -c 'import secrets; print(secrets.token_hex(32))' >"$cluster/password"
initdb -D "$data" --username="$bootstrap" --pwfile="$cluster/password" --auth=scram-sha-256 --no-locale -E UTF8 >/dev/null
{ printf '*:%s:postgres:%s:' "$port" "$bootstrap"; cat "$cluster/password"; } >"$cluster/pgpass"
pg_ctl -D "$data" -l "$cluster/server.log" -o "$server_options -p $port" -w start >/dev/null || {
  cat "$cluster/server.log" >&2
  exit 1
}

test_options=''
on_cluster() {
  env -i PATH="$PATH" LC_ALL=C PGPASSFILE="$cluster/pgpass" PGHOST="$db_host" PGPORT="$port" PGDATABASE=postgres PGUSER="$bootstrap" PGOPTIONS="$test_options" "$@"
}

expect_migration_failure() {
  expected=$1
  if on_cluster psql -X -q -v ON_ERROR_STOP=1 -f "$migration" >"$migration_output" 2>&1; then
    echo "Migration unexpectedly passed. Expected error: $expected" >&2
    exit 1
  fi
  if ! grep -Fq "$expected" "$migration_output"; then
    cat "$migration_output" >&2
    exit 1
  fi
}

check_source_untouched() {
  untouched=$(on_cluster psql -X -qAt -v ON_ERROR_STOP=1 -c "SELECT to_regnamespace('yello_lead_pilot') IS NULL
    AND has_table_privilege('authenticated', 'yello_pilot_mcrm_0001_0002.sales', 'SELECT')
    AND (SELECT NOT relrowsecurity FROM pg_class WHERE oid = 'yello_pilot_mcrm_0001_0002.sales'::regclass)
    AND (SELECT count(*) = 2 AND bool_and(bill_amount IS NULL) FROM yello_pilot_mcrm_0001_0002.sales)")
  [ "$untouched" = t ]
}

on_cluster psql -X -q -v ON_ERROR_STOP=1 -f supabase/pilot/local-fixture.sql
python3 - "$manifest" <<'PY'
import sys
from pathlib import Path
rows = ['item_id\tsource_column\tasset_id\tbyte_size']
for item, count in [('13555686638', 6), ('13555762598', 17)]:
    rows.extend(f'{item}\tfiles_1\t{asset}\t{asset * 100}' for asset in range(1, count + 1))
Path(sys.argv[1]).write_text('\n'.join(rows) + '\n')
PY
on_cluster python3 scripts/pilot/verify-document-manifest.py "$manifest"
on_cluster psql -X -q -v ON_ERROR_STOP=1 -c "UPDATE yello_pilot_mcrm_0001_0002.document_refs SET asset_id = '999999' WHERE item_id = '13555686638' AND asset_id = '1'"
if on_cluster python3 scripts/pilot/verify-document-manifest.py "$manifest"; then
  echo 'A same-count document substitution unexpectedly passed' >&2
  exit 1
fi
on_cluster psql -X -q -v ON_ERROR_STOP=1 -c "UPDATE yello_pilot_mcrm_0001_0002.document_refs SET asset_id = '1' WHERE item_id = '13555686638' AND asset_id = '999999'"
# A complete copy of the staging data and caller settings cannot establish the target.
test_options='-c yello.pilot_project_ref=bbkgwqoigmznxirztkii'
expect_migration_failure 'Pilot database project marker is missing or untrusted'
check_source_untouched

on_cluster psql -X -q -v ON_ERROR_STOP=1 -f supabase/pilot/bootstrap-project-marker.sql
on_cluster psql -X -q -v ON_ERROR_STOP=1 -c "UPDATE yello_lead_pilot_target.project_marker SET project_ref = 'wrong-project'"
expect_migration_failure 'Pilot database project does not match the marker'
check_source_untouched
on_cluster psql -X -q -v ON_ERROR_STOP=1 -c "UPDATE yello_lead_pilot_target.project_marker SET project_ref = 'bbkgwqoigmznxirztkii'"
test_options=''
on_cluster psql -X -q -v ON_ERROR_STOP=1 -c "INSERT INTO yello_lead_pilot_target.project_marker VALUES ('extra-project')"
expect_migration_failure 'Pilot database project does not match the marker'
check_source_untouched
on_cluster psql -X -q -v ON_ERROR_STOP=1 -c "DELETE FROM yello_lead_pilot_target.project_marker WHERE project_ref = 'extra-project'"

on_cluster psql -X -q -v ON_ERROR_STOP=1 -c 'ALTER TABLE yello_lead_pilot_target.project_marker OWNER TO authenticated'
expect_migration_failure 'Pilot database project marker is missing or untrusted'
check_source_untouched
on_cluster psql -X -q -v ON_ERROR_STOP=1 -c 'ALTER TABLE yello_lead_pilot_target.project_marker OWNER TO postgres'
on_cluster psql -X -q -v ON_ERROR_STOP=1 -c 'ALTER SCHEMA yello_lead_pilot_target OWNER TO authenticated'
expect_migration_failure 'Pilot database project marker is missing or untrusted'
check_source_untouched
on_cluster psql -X -q -v ON_ERROR_STOP=1 -c 'ALTER SCHEMA yello_lead_pilot_target OWNER TO postgres'
on_cluster psql -X -q -v ON_ERROR_STOP=1 -c 'GRANT CREATE ON SCHEMA yello_lead_pilot_target TO authenticated'
expect_migration_failure 'Pilot database project marker is missing or untrusted'
check_source_untouched
on_cluster psql -X -q -v ON_ERROR_STOP=1 -c 'REVOKE CREATE ON SCHEMA yello_lead_pilot_target FROM authenticated'
on_cluster psql -X -q -v ON_ERROR_STOP=1 -c 'GRANT UPDATE (project_ref) ON yello_lead_pilot_target.project_marker TO authenticated'
expect_migration_failure 'Pilot database project marker is missing or untrusted'
check_source_untouched
on_cluster psql -X -q -v ON_ERROR_STOP=1 -c 'REVOKE UPDATE (project_ref) ON yello_lead_pilot_target.project_marker FROM authenticated'
on_cluster psql -X -q -v ON_ERROR_STOP=1 -c 'GRANT DELETE ON yello_lead_pilot_target.project_marker TO authenticated'
expect_migration_failure 'Pilot database project marker is missing or untrusted'
check_source_untouched
on_cluster psql -X -q -v ON_ERROR_STOP=1 -c 'REVOKE DELETE ON yello_lead_pilot_target.project_marker FROM authenticated'

on_cluster psql -X -q -v ON_ERROR_STOP=1 -c "INSERT INTO yello_pilot_mcrm_0001_0002.sales VALUES ('18440099980', '13555999999', 'Not in pilot', 'Open', '2026-02-01', NULL)"
expect_migration_failure 'Pilot source metadata mismatch'
on_cluster psql -X -q -v ON_ERROR_STOP=1 -c "DELETE FROM yello_pilot_mcrm_0001_0002.sales WHERE item_id = '13555999999'"
on_cluster psql -X -q -v ON_ERROR_STOP=1 -c 'ALTER TABLE yello_pilot_mcrm_0001_0002.document_refs DROP CONSTRAINT document_refs_byte_size_check'
expect_migration_failure 'Pilot source constraints mismatch'
on_cluster psql -X -q -v ON_ERROR_STOP=1 -c 'ALTER TABLE yello_pilot_mcrm_0001_0002.document_refs ADD CONSTRAINT document_refs_byte_size_check CHECK (byte_size > 0)'
on_cluster psql -X -q -v ON_ERROR_STOP=1 -f "$migration"
on_cluster psql -X -q -v ON_ERROR_STOP=1 -f supabase/pilot/local-acceptance.sql
on_cluster python3 scripts/pilot/verify-document-manifest.py "$manifest"
