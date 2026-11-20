-- Owner-only bootstrap from the verified yello-crm-test dashboard SQL Editor.
BEGIN;
SET LOCAL ROLE postgres;
CREATE SCHEMA yello_lead_pilot_target AUTHORIZATION postgres;
REVOKE ALL ON SCHEMA yello_lead_pilot_target FROM PUBLIC, anon, authenticated, service_role;
CREATE TABLE yello_lead_pilot_target.project_marker (project_ref text PRIMARY KEY);
REVOKE ALL ON TABLE yello_lead_pilot_target.project_marker FROM PUBLIC, anon, authenticated, service_role;
INSERT INTO yello_lead_pilot_target.project_marker (project_ref) VALUES ('bbkgwqoigmznxirztkii');
COMMIT;
