#!/usr/bin/env python3
"""Exercise production handlers against the local Auth/PostgREST transport."""
import importlib.util
import os
from pathlib import Path

spec = importlib.util.spec_from_file_location('hosted_acceptance', Path(__file__).with_name('hosted-acceptance.py'))
acceptance = importlib.util.module_from_spec(spec)
spec.loader.exec_module(acceptance)
App, request = acceptance.App, acceptance.request

for initial in (None, *acceptance.VALUES):
    inputs = acceptance.rehearsal_statuses(initial)
    assert set(inputs) == acceptance.VALUES
    assert inputs[0] == (initial or 'New Lead')

origin = os.environ['YELLO_PILOT_APP_ORIGIN']
first, second = acceptance.FIRST, acceptance.SECOND
rep_a = '10000000-0000-0000-0000-000000000002'
rep_b = '10000000-0000-0000-0000-000000000003'
run = '20000000-0000-0000-0000-000000000001'
manager = App(origin, 'management', run)
rep = App(origin, 'rep', run)


def check_unusable_forms():
    controls = ''.join(f'<input type="hidden" name="{name}" value="{val}">' for name, val in
                       {'field': 'status', 'run': run, 'role': 'rep', 'item': first, 'revision': '4'}.items())
    fields = '<label>Lead Status<select name="value"><option value="Nurture">Nurture</option></select></label>'
    save = '<button type="submit">Save status</button>'
    credentials = {'email': 'rep@example.invalid', 'password': 'mock-password-canary'}
    login_form = '<label>Email<input name="email"></label><label>Password<input name="password" type="password"></label>'
    login_button = '<button type="submit">Sign in</button>'
    with acceptance.rehearsal_page(origin) as page:
        requests = []
        page.goto(origin + '/rep-leads')
        page.on('request', lambda request: requests.append(request.method))
        cases = [
            ('edit', controls + '<fieldset disabled>' + fields + save + '</fieldset>'),
            ('edit', controls + fields.replace('<option', '<optgroup disabled><option').replace('</option>', '</option></optgroup>') + save),
            ('edit', controls + '<input type="hidden" name="revision" value="4">' + fields + save),
            ('session', login_form.replace('<input', '<input disabled') + login_button),
            ('session', login_form + login_button.replace('<button', '<button disabled')),
        ]
        for action, widgets in cases:
            page.set_content(f'<form action="/api/lead-pilot/{action}" method="post">{widgets}</form>')
            try:
                if action == 'session':
                    acceptance.submit_login(page, credentials, rep, first)
                else:
                    acceptance.save_rendered_status(page, rep, first, {first: '4'}, 'Nurture')
            except acceptance.GateError:
                pass
            else:
                raise AssertionError('Unusable form passed')
        assert 'POST' not in requests


check_unusable_forms()

# Only the canonical rep detail is a valid login result.
destination = '/rep-leads?leadId=' + first + '&run=' + run
for target in (destination, origin + destination):
    assert acceptance.login_redirect_allowed(303, target, origin, destination)
for status, target in [(307, destination), (308, destination), (303, '/lead-management'),
                       (303, 'https://other.invalid' + destination), (303, None)]:
    assert not acceptance.login_redirect_allowed(status, target, origin, destination)
for cache in ('', 'no-store', 'private', 'public, max-age=3600', 'private, no-store, public'):
    try:
        acceptance.check_private(cache)
    except acceptance.GateError:
        pass
    else:
        raise AssertionError('Unsafe cache policy passed')


def login(app, email, password='mock-password-canary'):
    return app.post('/api/lead-pilot/session', {'role': app.role, 'action': 'login', 'email': email, 'password': password})


def edit(app, item, revision, field, value, use_run=True):
    fields = {'role': app.role, 'item': item, 'revision': revision, 'field': field, 'value': value}
    if use_run:
        fields['run'] = run
    return app.post('/api/lead-pilot/edit', fields)


# A valid signed-out request under the byte limit redirects. One over it is rejected.
base = b'action=login&role=rep&padding='
for size, expected in ((6000, 303), (6001, 400)):
    chunks = iter([base, b'x' * (size - len(base))])
    assert request(manager.opener, origin + '/api/lead-pilot/session', body=chunks, headers={
        'Origin': origin, 'Content-Type': 'application/x-www-form-urlencoded',
    })[0] == expected
assert manager.page().contains('Sign in')
assert rep.page(first).contains('Sign in')
for notice in ('login', 'login', 'throttled'):
    response = login(manager, 'manager@example.invalid', 'bad-password-canary')
    assert 'notice=' + notice in response.get('Location', '')
    assert response.get('Set-Cookie') is None
response = login(manager, 'manager@example.invalid')
cookie = response.get('Set-Cookie', '').lower()
assert 'httponly' in cookie and 'samesite=strict' in cookie
assert not any(x.startswith('/client-profile') for x in manager.page().links)
assert manager.page().contains('MCRM 0001') and manager.page().contains('MCRM 0002')
assert manager.page(first).contains('Pilot Rep A') and manager.page(first).contains('Pilot Rep B')
assert request(manager.opener, origin + '/api/lead-pilot/edit', body=b'role=management', headers={
    'Origin': 'https://foreign.example.invalid', 'Content-Type': 'application/x-www-form-urlencoded',
})[0] == 403
assert edit(manager, first, '1', 'cost', '0', use_run=False).get('X-Yello-Pilot-Revision') == '2'
assert edit(manager, first, '2', 'cost', '', use_run=False).get('X-Yello-Pilot-Revision') == '3'
assert edit(manager, first, '3', 'owner', rep_a).get('X-Yello-Pilot-Revision') == '4'
assert edit(manager, second, '1', 'owner', rep_b).get('X-Yello-Pilot-Revision') == '2'
assert login(rep, 'revoked@example.invalid').get('Set-Cookie') is None
assert login(rep, 'rep@example.invalid').get('Set-Cookie')
assert rep.page().contains('MCRM 0001') and not rep.page().contains('MCRM 0002')
assert not any(x.startswith('/client-profile') for x in rep.page().links)
assert rep.page(second).contains('Lead unavailable.')
assert rep.page('LOCAL-TEST').contains('Lead unavailable.')
assert not rep.page(first).contains('Lead Cost')
assert 'notice=forbidden' in edit(rep, first, '4', 'cost', '9').get('Location', '')
assert 'notice=forbidden' in edit(rep, first, '4', 'owner', rep_b).get('Location', '')
assert 'notice=forbidden' in edit(rep, second, '2', 'status', 'Nurture').get('Location', '')
assert 'notice=invalid' in edit(rep, first, '4', 'status', 'Qualified').get('Location', '')
with acceptance.rehearsal_page(origin) as page:
    revisions = {first: '4', second: '2'}
    for target, expected, creds in [
        ('Working On It', '5', {'email': 'rep@example.invalid', 'password': 'mock-password-canary'}),
        ('Nurture', '6', None),
    ]:
        acceptance.detail_from_management(page, rep, first, creds)
        acceptance.save_rendered_status(page, rep, first, revisions, target)
        assert revisions == {first: expected, second: '2'}
        reload = page.reload()
        assert reload.status == 200
        acceptance.check_private(reload.headers.get('cache-control', ''))
        assert page.get_by_label('Lead Status').input_value() == target
assert 'notice=stale' in edit(rep, first, '4', 'status', 'Working On It').get('Location', '')
assert manager.page(first).contains('Nurture')
assert edit(manager, first, '6', 'owner', '').get('X-Yello-Pilot-Revision') == '7'
assert rep.page().contains('No leads available.')
assert rep.page(first).contains('Lead unavailable.')
assert 'notice=forbidden' in edit(rep, first, '7', 'status', 'Nurture').get('Location', '')
rep.sign_out()
assert rep.page().contains('Sign in')
manager.sign_out()
assert manager.page().contains('Sign in')
print('Production handlers and mocked Auth/PostgREST passed HTTP smoke checks.')
