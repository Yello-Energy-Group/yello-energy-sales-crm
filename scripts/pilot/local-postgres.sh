#!/bin/sh
set -eu

migration=supabase/migrations/202611190001_lead_pilot.sql
manifest=$(mktemp)
trap 'rm -f "$manifest"' EXIT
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
if PGOPTIONS='-c yello.pilot_project_ref=wrong-project' psql -X -q -v ON_ERROR_STOP=1 -f "$migration"; then
  echo 'The wrong project unexpectedly passed' >&2
  exit 1
fi
export PGOPTIONS='-c yello.pilot_project_ref=bbkgwqoigmznxirztkii'
psql -X -q -v ON_ERROR_STOP=1 -c "INSERT INTO yello_pilot_mcrm_0001_0002.sales VALUES ('18440099980', '13555999999', 'Not in pilot', 'Open', '2026-02-01', NULL)"
if psql -X -q -v ON_ERROR_STOP=1 -f "$migration"; then
  echo 'A same-board extra source record unexpectedly passed' >&2
  exit 1
fi
psql -X -q -v ON_ERROR_STOP=1 -c "DELETE FROM yello_pilot_mcrm_0001_0002.sales WHERE item_id = '13555999999'"
constraint_output=$(mktemp)
trap 'rm -f "$manifest" "$constraint_output"' EXIT
psql -X -q -v ON_ERROR_STOP=1 -c 'ALTER TABLE yello_pilot_mcrm_0001_0002.document_refs DROP CONSTRAINT document_refs_byte_size_check'
if psql -X -q -v ON_ERROR_STOP=1 -f "$migration" >"$constraint_output" 2>&1; then
  echo 'A source with correct rows and a missing constraint unexpectedly passed' >&2
  exit 1
fi
if ! grep -Fq 'Pilot source constraints mismatch' "$constraint_output"; then
  cat "$constraint_output" >&2
  exit 1
fi
psql -X -q -v ON_ERROR_STOP=1 -c 'ALTER TABLE yello_pilot_mcrm_0001_0002.document_refs ADD CONSTRAINT document_refs_byte_size_check CHECK (byte_size > 0)'
psql -X -q -v ON_ERROR_STOP=1 -f "$migration"
psql -X -q -v ON_ERROR_STOP=1 -f supabase/pilot/local-acceptance.sql
python3 scripts/pilot/verify-document-manifest.py "$manifest"
