#!/usr/bin/env python3
"""Compare the owner-supplied private reference metadata with the source without changing its rows."""
import csv
import re
import subprocess
import sys
from collections import Counter
from pathlib import Path

ITEM_COUNTS = {"13555686638": 6, "13555762598": 17}
COLUMNS = ["item_id", "source_column", "asset_id", "byte_size"]


def manifest(path):
    with Path(path).open(encoding="utf-8", newline="") as file:
        lines = csv.reader(file, delimiter="\t")
        if next(lines, []) != COLUMNS:
            raise ValueError
        records = list(lines)
    if any(
        len(row) != 4 or row[0] not in ITEM_COUNTS
        or not re.fullmatch(r"[A-Za-z0-9_]+", row[1])
        or not re.fullmatch(r"[0-9]+", row[2])
        or not re.fullmatch(r"[1-9][0-9]{0,18}", row[3])
        or int(row[3]) > 9223372036854775807
        for row in records
    ) or Counter(row[0] for row in records) != ITEM_COUNTS or len({tuple(row[:3]) for row in records}) != 23:
        raise ValueError
    return "".join("\t".join(row) + "\n" for row in records)


def main():
    if len(sys.argv) != 2:
        raise SystemExit("Usage: verify-document-manifest.py <private-manifest.tsv>")
    try:
        data = manifest(sys.argv[1])
    except (OSError, ValueError):
        raise SystemExit("Invalid pilot reference manifest") from None
    sql = r"""\set ON_ERROR_STOP on
BEGIN;
CREATE TEMP TABLE expected_refs (item_id text, source_column text, asset_id text, byte_size bigint);
COPY expected_refs FROM STDIN;
""" + data + r"""\.
DO $$
BEGIN
  IF EXISTS (
    (SELECT * FROM pg_temp.expected_refs EXCEPT ALL SELECT item_id, source_column, asset_id, byte_size FROM yello_pilot_mcrm_0001_0002.document_refs)
    UNION ALL
    (SELECT item_id, source_column, asset_id, byte_size FROM yello_pilot_mcrm_0001_0002.document_refs EXCEPT ALL SELECT * FROM pg_temp.expected_refs)
  ) THEN RAISE EXCEPTION 'Pilot document reference set mismatch'; END IF;
  IF (SELECT count(*) FROM yello_pilot_mcrm_0001_0002.sales) <> 2 OR EXISTS (
    SELECT 1 FROM (VALUES ('13555686638', 'MCRM 0001', 6), ('13555762598', 'MCRM 0002', 17)) e(item_id, migration_ref, documents)
    LEFT JOIN yello_pilot_mcrm_0001_0002.sales s USING (item_id)
    WHERE s.board_id IS DISTINCT FROM '18440099980' OR s.migration_ref IS DISTINCT FROM e.migration_ref
      OR s.source_status IS DISTINCT FROM 'Open' OR s.bill_amount IS NOT NULL OR s.sales_date IS NULL
      OR (SELECT count(*) FROM yello_pilot_mcrm_0001_0002.document_refs d WHERE d.item_id = e.item_id) <> e.documents
  ) THEN RAISE EXCEPTION 'Pilot source rows mismatch'; END IF;
END;
$$;
ROLLBACK;
"""
    result = subprocess.run(["psql", "-X", "-q", "-v", "ON_ERROR_STOP=1"], input=sql, text=True, capture_output=True)
    if result.returncode:
        raise SystemExit("Pilot source reconciliation failed")
    print("Pilot source rows and private document references match (6 / 17).")


if __name__ == "__main__":
    main()
