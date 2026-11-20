#!/usr/bin/env python3
"""Owner-run acceptance against the designated test project and an HTTPS pilot app."""
import argparse
from contextlib import contextmanager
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


class Screen(HTMLParser):
    def __init__(self, html):
        super().__init__()
        self.links = []
        self.text = []
        self.scripting = False
        self.feed(html.decode())

    def handle_starttag(self, tag, attributes):
        attrs = dict(attributes)
        if tag == 'script':
            self.scripting = True
        elif tag == 'a' and attrs.get('href'):
            self.links.append(attrs['href'])

    def handle_endtag(self, tag):
        if tag == 'script':
            self.scripting = False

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

    def sign_out(self):
        self.post('/api/lead-pilot/session', {'action': 'logout', 'role': self.role})


@contextmanager
def rehearsal_page(origin):
    # This standalone runner handles credentials. Give the driver and Chromium
    # only their runtime settings. Python's protocol logger also reads os.environ.
    runtime_keys = ('PATH', 'HOME', 'TMPDIR', 'LANG', 'LC_ALL', 'LD_LIBRARY_PATH',
                    'PLAYWRIGHT_BROWSERS_PATH', 'PLAYWRIGHT_NODEJS_PATH', 'CHROMIUM_BIN',
                    'XDG_CACHE_HOME', 'XDG_RUNTIME_DIR', 'SSL_CERT_FILE', 'NODE_EXTRA_CA_CERTS')
    previous = os.environ.copy()
    os.environ.clear()
    os.environ.update({k: previous[k] for k in runtime_keys if k in previous})
    try:
        from playwright.sync_api import sync_playwright
        with sync_playwright() as driver:
            browser = driver.chromium.launch(executable_path=os.environ.get('CHROMIUM_BIN') or None)
            try:
                context = browser.new_context(service_workers='block')
                context.route('**/*', lambda route: route.continue_() if route.request.url.startswith(origin + '/') else route.abort())
                page = context.new_page()
                page.set_default_timeout(10000)
                try:
                    yield page
                finally:
                    primary_failure = sys.exc_info()[0] is not None
                    try:
                        logout = context.request.post(origin + '/api/lead-pilot/session',
                                                      form={'action': 'logout', 'role': 'rep'},
                                                      headers={'Origin': origin}, max_redirects=0, timeout=10000)
                        check(logout.status == 303, 'Rehearsal browser logout failed')
                    except Exception:
                        if not primary_failure:
                            raise
            finally:
                browser.close()
    finally:
        os.environ.clear()
        os.environ.update(previous)


def check_private(cache_control):
    directives = {part.strip().lower() for part in cache_control.split(',')}
    check({'private', 'no-store'} <= directives and 'public' not in directives,
          'Application response was not private and uncached')


def form_submission(page, label, action):
    button = page.get_by_role('button', name=label, exact=True)
    check(button.count() == 1 and button.is_visible() and button.is_enabled(), 'Application submit button unavailable')
    form = page.locator('form').filter(has=button)
    check(form.count() == 1 and form.get_attribute('action') == action and form.get_attribute('method').lower() == 'post'
          and all(button.get_attribute(name) is None for name in ('formaction', 'formmethod', 'name')),
          'Unexpected application submission destination')
    return form, button


def login_redirect_allowed(status, location, origin, destination):
    return status == 303 and location in (destination, origin + destination)


def submit_login(page, credentials, app, item):
    check(page.url.startswith(app.origin + '/'), 'Application sign-in page has an unexpected origin')
    form, button = form_submission(page, 'Sign in', '/api/lead-pilot/session')
    for label, name in [('Email', 'email'), ('Password', 'password')]:
        field = form.get_by_label(label, exact=True)
        check(field.count() == 1 and field.is_editable(), 'Application credential input unavailable')
        field.fill(credentials[name])
    endpoint = app.origin + '/api/lead-pilot/session'
    destination = '/rep-leads?' + urlencode({'leadId': item, 'run': app.run})
    accepted = False

    def handle_login(route):
        nonlocal accepted
        if route.request.method != 'POST' or not route.request.is_navigation_request():
            route.abort()
            return
        # Inspect the first server response before Chromium gets a redirect.
        # The request context shares the browser session cookie jar.
        try:
            response = route.fetch(max_redirects=0, timeout=10000)
            try:
                accepted = login_redirect_allowed(response.status, response.headers.get('location'),
                                                  app.origin, destination)
            finally:
                response.dispose()
        except Exception:
            # Driver exceptions can include request details. Report a generic failure below.
            accepted = False
        # Complete the POST without a browser redirect. Only a validated GET follows.
        route.fulfill(status=204)

    page.route(endpoint, handle_login)
    try:
        with page.expect_response(lambda r: r.url == endpoint and r.request.method == 'POST'):
            button.click()
    finally:
        page.unroute(endpoint, handle_login)
    check(accepted, 'Unexpected application sign-in response')
    page.goto(app.origin + destination)


def detail_from_management(page, app, item, credentials=None):
    page.goto(app.origin + app.path(item, 'management'))
    if credentials is None:
        page.get_by_role('link', name='Open requested lead', exact=True).click()
    else:
        submit_login(page, credentials, app, item)
    page.get_by_role('heading', name='MCRM 0001', exact=True).wait_for()
    target = urlsplit(page.url)
    check(target.path == '/rep-leads' and sorted(parse_qsl(target.query)) == sorted([('leadId', item), ('run', app.run)]),
          'Role transition lost the requested lead or rehearsal')


def save_rendered_status(page, app, item, revisions, value):
    action = '/api/lead-pilot/edit'
    form, button = form_submission(page, 'Save status', action)
    select = form.locator('select[name="value"]')
    check(select.count() == 1 and select.is_enabled() and value in select.locator('option:enabled').evaluate_all(
        '(options) => options.map(option => option.value)'), 'Application status choice unavailable')
    select.select_option(value)
    # FormData preserves duplicate names and applies the browser's successful-control rules.
    fields = form.evaluate('(form) => Array.from(new FormData(form).entries())')
    expected = {'role': 'rep', 'item': item, 'run': app.run, 'revision': revisions[item], 'field': 'status', 'value': value}
    check(len(fields) == len(expected) and dict(fields) == expected, 'Application form does not match the rehearsal')
    with page.expect_response(lambda r: r.url == app.origin + action and r.request.method == 'POST') as posted:
        button.click(no_wait_after=True)
    record_status_save(posted.value, item, revisions)
    saved_query = urlencode({'leadId': item, 'run': app.run, 'notice': 'saved'})
    page.wait_for_url(app.origin + '/rep-leads?' + saved_query, wait_until='domcontentloaded')


def record_status_save(response, item, revisions):
    headers = response.headers
    check(response.status == 303, 'Unexpected application status edit response')
    # Once the server acknowledges a committed revision, cleanup needs it even
    # if the redirect, cache policy, or subsequent detail check fails.
    revisions[item] = safe_revision(headers.get('x-yello-pilot-revision'), revisions[item])
    check('notice=saved' in headers.get('location', ''), 'Application status edit did not save')
    check_private(headers.get('cache-control', ''))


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
        verify_owners(original[FIRST]['owner_id'], rep_b)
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
        with rehearsal_page(args.app_origin) as page:
            for status, login_fields in [(initial_status, credentials['rep']), (rep_status, None)]:
                detail_from_management(page, rep_app, FIRST, login_fields)
                save_rendered_status(page, rep_app, FIRST, revisions, status)
                reload = page.reload()
                check(reload is not None and reload.status == 200, 'Application detail could not be reopened')
                check_private(reload.headers.get('cache-control', ''))
                check(page.get_by_label('Lead Status').input_value() == status,
                      'Independent application reload did not show the edit')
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
