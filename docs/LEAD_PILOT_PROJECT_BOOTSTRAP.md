# One-time dashboard bootstrap for the lead pilot

The project marker is an assertion made by the owner in a trusted Supabase dashboard session. It is a prerequisite for the separately reviewed migration.

1. Patrick or the authorized project owner opens the Supabase Dashboard and verifies the `yello-crm-test` project and its reference `bbkgwqoigmznxirztkii`. Use the SQL Editor for that verified project. [Open the project dashboard](https://supabase.com/dashboard/project/bbkgwqoigmznxirztkii).
2. Copy the reviewed SQL from [bootstrap-project-marker.sql](../supabase/pilot/bootstrap-project-marker.sql) into the editor and run it once as the database owner. It creates a private schema and table owned by `postgres`. The table stores the verified project reference in one row. The bootstrap changes only the marker objects.
3. If the marker already exists or the migration rejects it, return to the verified dashboard for owner review. The migration requires the owner-controlled marker before changing source data or privileges. A command-line setting cannot establish the project identity.

Run the pilot migration separately after independent review and owner authorization, using the verified connection in the [pilot runbook](LEAD_PILOT.md). Leave the hosted migration on hold until those gates pass.
