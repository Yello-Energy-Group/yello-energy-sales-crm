#!/usr/bin/env python3
"""Owner-run acceptance against the designated test project and an HTTPS pilot app."""
import argparse
import getpass
import http.cookiejar
import json
import os
import re
import subprocess
import sys
import uuid
from html.parser import HTMLParser
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import parse_qsl, urlencode, urlsplit
from urllib.request import HTTPCookieProcessor, HTTPRedirectHandler, Request, build_opener

PROJECT = 'bbkgwqoigmznxirztkii'
UPSTREAM = f'https://{PROJECT}.supabase.co'
FIRST, SECOND = '13555686638', '13555762598'
REP_KEYS = {'item_id', 'migration_ref', 'source_status', 'sales_date', 'bill_amount', 'document_count', 'lead_status', 'revision'}
VALUES = {'New Lead', 'Working On It', 'Nurture'}


class GateError(Exception):
    pass


def check(condition, message):
    if not condition:
        raise GateError(message)


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def request(opener, url, *, body=None, headers=None):
    try:
        response = opener.open(Request(url, body, headers or {}), timeout=15)
    except HTTPError as error:
        response = error
    with response:
        return response.status, response.headers, response.read()


class Rest:
    def __init__(self, key):
        self.key = key
        self.opener = build_opener(NoRedirect())

    def call(self, path, body, token=None, extra=None):
        headers = {'apikey': self.key, 'Content-Type': 'application/json', **(extra or {})}
        if token:
            headers['Authorization'] = f'Bearer {token}'
        return request(self.opener, UPSTREAM + path, body=json.dumps(body).encode(), headers=headers)

    def sign_in(self, credentials, expected_id):
        status, _, payload = self.call('/auth/v1/token?grant_type=password', credentials)
        check(status == 200, 'Test project authentication failed')
        answer = json.loads(payload)
        check(answer['user']['id'] == str(expected_id), 'Test identity did not match owner designation')
        return answer['access_token']

    def rpc(self, token, name, body=None, expected=200):
        status, _, payload = self.call('/rest/v1/rpc/yello_pilot_' + name, body or {}, token)
        check(status == expected, f'Direct PostgREST {name} returned HTTP {status}; expected {expected}')
        return json.loads(payload) if status == 200 else None


class Form:
    def __init__(self, attrs):
        self.action = attrs.get('action', '')
        self.method = attrs.get('method', 'get').lower()
        self.controls = {}
        self.options = {}
        self.can_submit = False


class Screen(HTMLParser):
    def __init__(self, html):
        super().__init__()
        self.links = []
        self.forms = []
        self.current = None
        self.selection = None
        self.groups = []
        self.text = []
        self.scripting = False
        self.feed(html.decode())

    def handle_starttag(self, tag, attributes):
        attrs = dict(attributes)
        if tag == 'script':
            self.scripting = True
        if tag == 'a' and attrs.get('href'):
            self.links.append(attrs['href'])
        if tag == 'form':
            self.current = Form(attrs)
        if tag in ('fieldset', 'optgroup'):
            self.groups.append((tag, 'disabled' in attrs))
        if self.current is None or 'disabled' in attrs or any(disabled for _, disabled in self.groups):
            return
        if tag == 'input' and attrs.get('type') == 'hidden' and attrs.get('name'):
            self.current.controls[attrs['name']] = attrs.get('value', '')
        elif tag == 'select' and attrs.get('name'):
            self.selection = attrs['name']
            self.current.options[self.selection] = set()
        elif tag == 'option' and self.selection and 'value' in attrs:
            self.current.options[self.selection].add(attrs['value'])
            if 'selected' in attrs:
                self.current.controls[self.selection] = attrs['value']
        elif tag == 'button' and attrs.get('type', 'submit') == 'submit':
            self.current.can_submit = not any(key in attrs for key in ('formaction', 'formmethod', 'name'))

    def handle_endtag(self, tag):
        if tag in ('fieldset', 'optgroup') and self.groups and self.groups[-1][0] == tag:
            self.groups.pop()
        if tag == 'script':
            self.scripting = False
        if tag == 'select':
            self.selection = None
        if tag == 'form' and self.current is not None:
            self.forms.append(self.current)
            self.current = None

    def handle_data(self, data):
        if not self.scripting:
            self.text.append(data)

    def contains(self, value):
        return value in ''.join(self.text)


class App:
    def __init__(self, origin, role, run):
        self.origin = origin
        self.role = role
        self.run = run
        self.jar = http.cookiejar.CookieJar()
        self.opener = build_opener(NoRedirect(), HTTPCookieProcessor(self.jar))

    def path(self, item=None, role=None):
        route = '/lead-management' if (role or self.role) == 'management' else '/rep-leads'
        return route + '?' + urlencode({'run': self.run, **({'leadId': item} if item else {})})

    def page(self, item=None, role=None):
        return self.read_path(self.path(item, role))

    def read_path(self, path):
        status, headers, html = request(self.opener, self.origin + path)
        check(status == 200 and 'no-store' in headers.get('Cache-Control', '') and 'private' in headers.get('Cache-Control', ''), 'Application read was not private and uncached')
        return Screen(html)

    def post(self, route, form):
        status, headers, _ = request(self.opener, self.origin + route, body=urlencode(form).encode(),
                                     headers={'Content-Type': 'application/x-www-form-urlencoded', 'Origin': self.origin})
        check(status == 303 and 'no-store' in headers.get('Cache-Control', ''), 'Unexpected application mutation response')
        return headers

    def sign_in(self, credentials):
        self.page()
        response = self.post('/api/lead-pilot/session', {'action': 'login', 'role': self.role, 'run': self.run, **credentials})
        cookie = response.get('Set-Cookie', '').lower()
        check(all(term in cookie for term in ('httponly', 'secure', 'samesite=strict')), 'Application did not set a secure pilot session')

    def rehearsal_destination(self, href, item):
        check(isinstance(href, str), 'Missing rehearsal link')
        target = urlsplit(href)
        check(not target.scheme and not target.netloc and not target.fragment and target.path == '/rep-leads'
              and sorted(parse_qsl(target.query, keep_blank_values=True)) == sorted([('leadId', item), ('run', self.run)]),
              'Role transition lost the rehearsal or requested lead')
        return self.read_path(href)

    def enter_from_management(self, item, credentials=None):
        screen = self.page(item, 'management')
        if credentials is not None:
            forms = [form for form in screen.forms if form.controls.get('action') == 'login']
            check(len(forms) == 1 and forms[0].method == 'post' and forms[0].action == '/api/lead-pilot/session'
                  and forms[0].controls == {'role': 'management', 'item': item, 'run': self.run, 'action': 'login'},
                  'Role-switch sign-in form lost its rehearsal')
            response = self.post(forms[0].action, {**forms[0].controls, **credentials})
            return self.rehearsal_destination(response.get('Location'), item)
        links = [href for href in screen.links if urlsplit(href).path == '/rep-leads' and 'leadId=' in href]
        check(len(links) == 1, 'Wrong-role detail did not offer exactly one continuation')
        return self.rehearsal_destination(links[0], item)

    def edit_status(self, item, expected, value, screen=None):
        if screen is None:
            screen = self.page(item)
        forms = [form for form in screen.forms if form.controls.get('field') == 'status']
        check(len(forms) == 1, 'Application status form was unavailable')
        form = forms[0]
        check(form.method == 'post' and form.action == '/api/lead-pilot/edit' and form.can_submit,
              'Application status form did not offer the expected same-origin submission')
        expected_controls = {'role': self.role, 'item': item, 'run': self.run, 'revision': expected, 'field': 'status'}
        check({k: v for k, v in form.controls.items() if k != 'value'} == expected_controls
              and value in form.options.get('value', set()), 'Application form or status choice did not match the rehearsal')
        response = self.post(form.action, {**form.controls, 'value': value})
        check('notice=saved' in response.get('Location', ''), 'Application status edit did not save')
        return response.get('X-Yello-Pilot-Revision')

    def sign_out(self):
        self.post('/api/lead-pilot/session', {'action': 'logout', 'role': self.role})


def db(sql, **parameters):
    command = ['psql', '-X', '-qAt', '-w', '-v', 'ON_ERROR_STOP=1']
    for name, value in parameters.items():
        command += ['-v', f'{name}={value}']
    result = subprocess.run(command, input=sql, text=True, capture_output=True)
    check(result.returncode == 0, 'Owner database check failed or detected an intervening change')
    return json.loads(result.stdout)


def mapping(run, step, revision, value):
    payload = [{'board_id': '18440099980', 'item_id': FIRST, 'expected_revision': revision, 'status': value}]
    return db("SELECT yello_lead_pilot.apply_mapping(:'run'::uuid, :'step'::uuid, :'payload'::jsonb);",
              run=run, step=step, payload=json.dumps(payload))[0]


def rehearsal_statuses(status):
    initial = status or 'New Lead'
    edited = 'Nurture' if initial != 'Nurture' else 'Working On It'
    corrected, = VALUES - {initial, edited}
    return initial, edited, corrected


def verify_correction(run, step, revision, rep_id, statuses, conflict_id):
    record = db("""SELECT jsonb_build_object('id', m.conflict_id::text, 'prior', m.prior_status,
        'actual', m.actual_status, 'proposed', m.proposed_status, 'revision', m.row_revision::text,
        'has_edit_origin', (l.status_edit_event, l.status_edit_revision) = (m.edit_event_id, m.edit_revision)
          AND m.edit_revision = m.row_revision AND e.action = 'edit' AND e.field = 'lead_status'
          AND e.actor_id = :'rep_id'::uuid AND e.run_id = m.run_id
          AND e.prior_value = to_jsonb(m.prior_status) AND e.actual_value = to_jsonb(m.actual_status))
      FROM yello_lead_pilot.mapping_results m
      JOIN yello_lead_pilot.events e ON e.id = m.edit_event_id
      JOIN yello_lead_pilot.leads l ON (l.board_id, l.item_id) = (m.board_id, m.item_id)
      WHERE m.run_id = :'run'::uuid AND m.step_id = :'step'::uuid AND m.board_id = '18440099980'
        AND m.item_id = :'item' AND m.field = 'lead_status';""",
                rep_id=rep_id, run=run, step=step, item=FIRST)
    prior, actual, proposed = statuses
    check(record == {'id': conflict_id, 'prior': prior, 'actual': actual, 'proposed': proposed,
                     'revision': revision, 'has_edit_origin': True}, 'Correction audit did not identify the original rep edit and all three statuses')


def reconcile(manifest):
    command = Path(__file__).with_name('verify-document-manifest.py')
    check(subprocess.run([sys.executable, str(command), str(manifest)]).returncode == 0,
          'Exact private source metadata did not reconcile')


def safe_revision(value, before):
    check(isinstance(value, str) and value.isdigit() and int(value) == int(before) + 1, 'One tracked revision did not advance exactly once')
    return value


def main(args):
    parsed = urlsplit(args.app_origin)
    check(parsed.scheme == 'https' and parsed.netloc and not (parsed.username or parsed.password or parsed.path or parsed.query or parsed.fragment),
          'Use the owner-approved HTTPS application origin')
    check(os.environ.get('PGHOST') == f'db.{PROJECT}.supabase.co' and os.environ.get('PGDATABASE') == 'postgres'
          and os.environ.get('PGSSLMODE') == 'verify-full' and not os.environ.get('PGSERVICE'),
          'Owner SQL connection must use the exact test project host and TLS verification')
    key = os.environ.get('YELLO_PILOT_PUBLISHABLE_KEY', '')
    check(re.fullmatch(r'sb_publishable_[A-Za-z0-9_-]+', key), 'A test-project publishable key is required')
    check(sys.stdin.isatty(), 'Use a terminal for secure credential entry')
    reconcile(args.manifest)
    credentials = {}
    for actor in ('manager', 'rep'):
        credentials[actor] = {'email': getpass.getpass(f'{actor.capitalize()} test email: '),
                              'password': getpass.getpass(f'{actor.capitalize()} test password: ')}
    run = str(uuid.uuid4())
    print(f'Pilot run {run}', flush=True)
    rest = Rest(key)
    sessions = {}
    apps = {}
    revisions = None
    original = None
    try:
        sessions['manager'] = rest.sign_in(credentials['manager'], args.manager)
        sessions['rep'] = rest.sign_in(credentials['rep'], args.rep_a)
        manager, rep = sessions['manager'], sessions['rep']
        check(rest.rpc(manager, 'role') == 'management' and rest.rpc(rep, 'role') == 'rep', 'Direct API roles differ from the designations')
        rest.rpc(rep, 'management_leads', expected=403)
        rest.rpc(rep, 'rep_choices', expected=403)
        no_session, _, _ = rest.call('/rest/v1/rpc/yello_pilot_role', {})
        check(no_session in (401, 403, 404), 'Anonymous direct API unexpectedly reached the pilot')
        for schema, table in [('yello_lead_pilot', 'costs'), ('yello_pilot_mcrm_0001_0002', 'document_refs')]:
            status, _, _ = request(rest.opener, UPSTREAM + '/rest/v1/' + table,
                                   headers={'Accept-Profile': schema, 'apikey': key, 'Authorization': f'Bearer {rep}'})
            check(status in (401, 403, 404, 406), 'A private backing table was readable directly through PostgREST')
        choices = rest.rpc(manager, 'rep_choices')
        check({str(args.rep_a), str(args.rep_b)} <= {row['user_id'] for row in choices}
              and all(set(row) == {'user_id', 'display_label'} for row in choices), 'Designated roster did not match')
        rows = rest.rpc(manager, 'management_leads')
        original = {row['item_id']: row for row in rows}
        check(len(rows) == 2 and set(original) == {FIRST, SECOND}, 'Management did not receive exactly two leads')
        for item, reference, count in [(FIRST, 'MCRM 0001', 6), (SECOND, 'MCRM 0002', 17)]:
            row = original[item]
            check(row['migration_ref'] == reference and row['document_count'] == count and row['bill_amount'] is None
                  and row['source_status'] == 'Open' and (row['lead_status'] is None or row['lead_status'] in VALUES),
                  'Pilot row did not match the safe rehearsal preconditions')
        # An initial correction needs to establish a baseline without replacing a pre-existing override.
        initial_status, rep_status, corrected_status = rehearsal_statuses(original[FIRST]['lead_status'])
        for label, role in [('manager', 'management'), ('rep', 'rep')]:
            apps[label] = App(args.app_origin, role, run)
            apps[label].sign_in(credentials[label])
        check(all(ref in ''.join(apps['manager'].page().text) for ref in ('MCRM 0001', 'MCRM 0002')), 'Management screen did not display both leads')
        check(apps['rep'].page().contains('Lead Register'), 'Rep screen did not display the lead register')
        revisions = db("SELECT yello_lead_pilot.begin_rehearsal(:'run'::uuid, :'manager'::uuid, :'rep_a'::uuid, :'rep_b'::uuid);",
                       run=run, manager=args.manager, rep_a=args.rep_a, rep_b=args.rep_b)
        check(all(revisions[item] == original[item]['revision'] for item in (FIRST, SECOND)), 'A row changed before checkpoint creation')
        conflict_count = "SELECT to_jsonb(count(*)) FROM yello_lead_pilot.mapping_results WHERE run_id = :'run'::uuid AND edit_event_id IS NOT NULL;"
        check(db(conflict_count, run=run) == 0, 'Rehearsal did not begin with an empty conflict history')
        for schema, table in [('yello_lead_pilot', 'costs'), ('yello_pilot_mcrm_0001_0002', 'document_refs')]:
            status, _, _ = rest.call('/rest/v1/' + table, {}, rep, {'Content-Profile': schema})
            check(status in (401, 403, 404, 406), 'A private backing table admitted a direct PostgREST write')

        # Match the proposed baseline before mapping if the original unset status is an explicit edit.
        null_override = db("SELECT to_jsonb(status_override AND lead_status IS NULL) FROM yello_lead_pilot.checkpoints WHERE run_id = :'run'::uuid AND item_id = :'item';",
                           run=run, item=FIRST)
        if null_override:
            next_revision = rest.rpc(manager, 'set_status', {'p_item_id': FIRST, 'p_expected': revisions[FIRST], 'p_status': initial_status, 'p_run': run})
            revisions[FIRST] = safe_revision(next_revision, revisions[FIRST])
        applied = mapping(run, uuid.uuid4(), revisions[FIRST], initial_status)
        check(applied['conflict_id'] is None, 'Initial mapping did not apply')
        revisions[FIRST] = safe_revision(applied['revision'], revisions[FIRST])

        def assign(item, owner):
            next_revision = rest.rpc(manager, 'set_owner', {'p_item_id': item, 'p_expected': revisions[item], 'p_owner': owner, 'p_run': run})
            revisions[item] = safe_revision(next_revision, revisions[item])

        def verify_owners(first_owner, second_owner):
            rows = rest.rpc(manager, 'management_leads')
            check(len(rows) == 2 and {row['item_id']: (row['owner_id'], row['revision']) for row in rows} == {
                FIRST: (first_owner, revisions[FIRST]), SECOND: (second_owner, revisions[SECOND])
            }, 'Management did not confirm both actual owners and revisions')

        def verify_access_lost():
            check(rest.rpc(rep, 'rep_leads') == [] and rest.rpc(rep, 'rep_leads', {'p_item_id': FIRST}) == [],
                  'Same rep session retained direct list or detail access')
            rest.rpc(rep, 'set_status', {'p_item_id': FIRST, 'p_expected': revisions[FIRST],
                                        'p_status': rep_status, 'p_run': run}, expected=403)
            check(apps['rep'].page().contains('No leads available.') and apps['rep'].page(FIRST).contains('Lead unavailable.'),
                  'Same rep application session retained access after assignment changed')

        rep_a, rep_b = str(args.rep_a), str(args.rep_b)
        assign(SECOND, rep_b)
        assign(FIRST, rep_a)
        verify_owners(rep_a, rep_b)
        check([row['item_id'] for row in rest.rpc(rep, 'rep_leads', {'p_item_id': FIRST})] == [FIRST]
              and [row['item_id'] for row in rest.rpc(rep, 'rep_leads')] == [FIRST], 'Rep did not have access before clearing')
        assign(FIRST, None)
        verify_owners(None, rep_b)
        verify_access_lost()
        assign(FIRST, rep_a)
        verify_owners(rep_a, rep_b)
        basis = {'p_item_id': FIRST, 'p_expected': revisions[FIRST], 'p_run': run}
        rest.rpc(rep, 'set_owner', {**basis, 'p_owner': str(args.rep_a)}, expected=403)
        rest.rpc(rep, 'set_cost', {'p_item_id': FIRST, 'p_expected': revisions[FIRST], 'p_cost': original[FIRST]['lead_cost']}, expected=403)
        rep_rows = rest.rpc(rep, 'rep_leads')
        check(len(rep_rows) == 1 and rep_rows[0]['item_id'] == FIRST and set(rep_rows[0]) == REP_KEYS, 'Rep direct list was not scoped or exposed extra fields')
        check(rest.rpc(rep, 'rep_leads', {'p_item_id': SECOND}) == [], 'Other rep direct detail was visible')
        rest.rpc(rep, 'set_status', {'p_item_id': SECOND, 'p_expected': revisions[SECOND], 'p_status': rep_status, 'p_run': run}, expected=403)
        screen = apps['rep'].page()
        check(screen.contains('MCRM 0001') and not screen.contains('MCRM 0002') and not any(x.startswith('/client-profile') for x in screen.links),
              'Rep screen did not preserve the exact assignment scope')
        check(apps['rep'].page(SECOND).contains('Lead unavailable.'), 'Other rep application detail was visible')
        # Exercise both role transitions before restoring the shared checkpoint.
        rep_app = apps['rep']
        rep_app.sign_out()
        first_form = rep_app.enter_from_management(FIRST, credentials['rep'])
        revisions[FIRST] = safe_revision(rep_app.edit_status(FIRST, revisions[FIRST], initial_status, first_form), revisions[FIRST])
        second_form = rep_app.enter_from_management(FIRST)
        revisions[FIRST] = safe_revision(rep_app.edit_status(FIRST, revisions[FIRST], rep_status, second_form), revisions[FIRST])
        status_forms = [form for form in apps['rep'].page(FIRST).forms if form.controls.get('field') == 'status']
        check(len(status_forms) == 1 and status_forms[0].controls.get('value') == rep_status, 'Independent application reload did not show the edit')
        correction = uuid.uuid4()
        check(db(conflict_count, run=run) == 0, 'Correction started with a prior conflict')
        corrected = mapping(run, correction, revisions[FIRST], corrected_status)
        check(corrected['conflict_id'] and corrected['revision'] == revisions[FIRST] and db(conflict_count, run=run) == 1,
              'Correction did not record exactly one conflict without changing the revision')
        verify_correction(run, correction, revisions[FIRST], args.rep_a,
                          (initial_status, rep_status, corrected_status), corrected['conflict_id'])
        check(mapping(run, correction, revisions[FIRST], corrected_status) == corrected and db(conflict_count, run=run) == 1,
              'Replay did not preserve the original conflict')
        manager_rows = {row['item_id']: row for row in rest.rpc(manager, 'management_leads')}
        check(set(manager_rows) == {FIRST, SECOND} and manager_rows[FIRST]['lead_status'] == rep_status
              and manager_rows[SECOND]['lead_status'] == original[SECOND]['lead_status']
              and all(manager_rows[item]['revision'] == revisions[item] for item in (FIRST, SECOND)), 'Management did not reconcile both rows after correction')
        assign(FIRST, rep_b)
        verify_owners(rep_b, rep_b)
        verify_access_lost()
    finally:
        try:
            if revisions is not None:
                restored = db("SELECT yello_lead_pilot.restore_rehearsal(:'run'::uuid, :'first'::bigint, :'second'::bigint);",
                              run=run, first=revisions[FIRST], second=revisions[SECOND])
                for item in (FIRST, SECOND):
                    safe_revision(restored[item], revisions[item])
                verified = db("""SELECT to_jsonb(count(*) = 2 AND bool_and((l.owner_id, l.lead_status, l.status_override,
                    l.status_edit_event, l.status_edit_revision, l.mapped_status, l.mapped_run, l.mapped_step) IS NOT DISTINCT FROM
                    (c.owner_id, c.lead_status, c.status_override, c.status_edit_event, c.status_edit_revision, c.mapped_status, c.mapped_run, c.mapped_step)
                    AND l.revision > c.initial_revision) FROM yello_lead_pilot.checkpoints c JOIN yello_lead_pilot.leads l USING (board_id,item_id)
                    WHERE c.run_id = :'run'::uuid;""", run=run)
                check(verified, 'Restored provenance or owners did not match the checkpoint')
                final_rows = {row['item_id']: row for row in rest.rpc(sessions['manager'], 'management_leads')}
                check(set(final_rows) == {FIRST, SECOND} and all(final_rows[item] == {**original[item], 'revision': restored[item]}
                                                               for item in (FIRST, SECOND)), 'Final management records did not match the original fields')
                reconcile(args.manifest)
        finally:
            for app in apps.values():
                try:
                    app.sign_out()
                except Exception:
                    pass
            for token in sessions.values():
                try:
                    rest.call('/auth/v1/logout?scope=local', {}, token)
                except Exception:
                    pass
    print('Direct PostgREST, application reads and edits, correction replay, and guarded restoration passed.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--owner-authorized', required=True, action='store_true')
    parser.add_argument('--app-origin', required=True)
    parser.add_argument('--manifest', required=True, type=Path)
    parser.add_argument('--manager', required=True, type=uuid.UUID)
    parser.add_argument('--rep-a', required=True, type=uuid.UUID)
    parser.add_argument('--rep-b', required=True, type=uuid.UUID)
    try:
        main(parser.parse_args())
    except GateError as exc:
        sys.exit(str(exc) + '. Keep the wider import on hold and review any retained checkpoint.')
    except (Exception, KeyboardInterrupt):
        sys.exit('Hosted acceptance did not complete. Keep the wider import on hold and review any retained checkpoint.')
