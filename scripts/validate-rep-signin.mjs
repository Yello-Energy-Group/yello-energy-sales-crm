import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { access, mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const build = join(root, "rep-app", ".next");
const maxStartupMs = 12_000;
const runBrowser = process.argv.includes("--browser");
const accessCookieName = "yello_rep_session";
const markerCookieName = "yello_rep_session_seen";
const allocationId = "PL-TEST-ALLOC-001";
const allocationClient = "Test Allocation Prospect";
const managerEmail = "sales-allocation-manager@example.test";
const managerName = "Test Sales Allocation Manager";
const repAId = "12ab1234-0001-4000-8000-000000000001";
const inactiveRepId = "12ab1234-0003-4000-8000-000000000003";
const allocationPath = "/api/lead-management/assign";
const forbiddenText = /Demo Residential|repPreviewLeads|Direct Supplier Cost|Full GP Price|Rep GP Price|Minimum GP Price|MOCK_REFRESH_DO_NOT_RETAIN|MOCK_FORBIDDEN/;

async function withNext(key, check, https = false) {
  const socket = createServer().listen(0, "127.0.0.1");
  await once(socket, "listening");
  const { port } = socket.address();
  await new Promise((resolve) => socket.close(resolve));
  const origin = `http://127.0.0.1:${port}`;
  const publicOrigin = https ? `https://127.0.0.1:${port}` : origin;
  const server = spawn(process.execPath, [
    "--import", new URL("./mock-rep-supabase.mjs", import.meta.url).href,
    join(root, "node_modules", "next", "dist", "bin", "next"),
    "start", "rep-app", "--hostname", "127.0.0.1", "--port", String(port),
  ], {
    cwd: root,
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1", SUPABASE_PUBLISHABLE_KEY: key, YELLO_APP_ORIGIN: publicOrigin },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let log = "";
  server.stdout.on("data", (chunk) => { log += chunk; });
  server.stderr.on("data", (chunk) => { log += chunk; });
  const exited = once(server, "exit");

  const request = (path, options = {}) => fetch(`${origin}${path}`, { ...options, redirect: "manual" });
  try {
    const deadline = Date.now() + maxStartupMs;
    for (;;) {
      if (await request("/").then((response) => response.ok, () => false)) break;
      assert.equal(server.exitCode, null, log);
      assert.ok(Date.now() < deadline, `Production server did not start: ${log}`);
      await delay(80);
    }
    await check({ origin, publicOrigin, request });
  } finally {
    server.kill();
    await exited;
  }
}

function noStore(response) {
  assert.match(response.headers.get("cache-control") ?? "", /\bno-store\b/);
  return response;
}

function sessionCookie(response) {
  const header = response.headers.getSetCookie().find((value) => value.startsWith(`${accessCookieName}=`)) ?? "";
  assert.match(header, /^yello_rep_session=[^;]+/);
  assert.match(header, /HttpOnly/i);
  assert.match(header, /SameSite=Lax/i);
  assert.match(header, /Path=\//i);
  assert.match(header, /Max-Age=[1-9]\d*/i);
  assert.doesNotMatch(header, forbiddenText);
  return header.split(";")[0];
}

function sessionMarker(response) {
  const header = response.headers.getSetCookie().find((value) => value.startsWith(`${markerCookieName}=`)) ?? "";
  assert.match(header, /^yello_rep_session_seen=1;/);
  assert.match(header, /HttpOnly/i);
  assert.match(header, /SameSite=Lax/i);
  assert.match(header, /Path=\//i);
  assert.match(header, /Max-Age=[1-9]\d*/i);
  return header.split(";")[0];
}

function clearsSession(response) {
  for (const name of [accessCookieName, markerCookieName]) {
    const cookie = response.headers.getSetCookie().find((value) => value.startsWith(`${name}=`));
    assert.match(cookie ?? "", /Max-Age=0/i);
  }
}

function credentials(user, password = "mock password") {
  return new URLSearchParams({ email: user === managerEmail ? user : `${user}@example.invalid`, password });
}

function assignmentBody(overrides = {}) {
  return new URLSearchParams({
    lead_id: allocationId,
    expected_status: "New Lead",
    rep_id: repAId,
    handover_note: "  Call the synthetic prospect.  ",
    contact_due: "2027-04-04T02:30",
    sydney_offset: "+11:00",
    ...overrides,
  });
}

function deadlineLabel(html, instant) {
  const time = html.split(`<time dateTime="${instant}">`)[1];
  assert.ok(time, `Expected a rendered deadline for ${instant}`);
  return time.split("</time>")[0];
}

async function protectedRoutes(request, cookie) {
  for (const [path, method] of [
    ["/management-dashboard", "GET"], ["/rep-dashboard", "GET"], ["/access-control", "GET"],
    ["/gp-protection", "GET"], ["/pricing", "GET"], ["/client-profile", "GET"],
    ["/api/pricelist", "GET"], ["/api/pricing-options", "GET"], ["/api/deal-quote", "POST"],
  ]) {
    const response = await request(path, { method, headers: cookie ? { cookie } : {} });
    assert.ok([403, 404, 405].includes(response.status), `${method} ${path} returned ${response.status}`);
    assert.doesNotMatch(await response.text(), forbiddenText);
  }
}

async function scanAssets(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) await scanAssets(path);
    else if (/\.(js|css|json|map)$/.test(path)) {
      assert.doesNotMatch(await readFile(path, "utf8"), new RegExp(
        `${forbiddenText.source}|PL-TEST-001|PL-TEST-002|${allocationId}|yello_rep_memberships|yello_assign_lead|sb_publishable_http_test`
      ), path);
    }
  }
}

const appPaths = JSON.parse(await readFile(join(build, "server", "app-paths-manifest.json"), "utf8"));
assert.deepEqual(Object.keys(appPaths).filter((path) => !path.startsWith("/_")).sort(), [
  "/api/lead-management/assign/route", "/api/session/sign-in/route", "/api/session/sign-out/route",
  "/lead-management/page", "/page", "/rep-leads/[id]/page", "/rep-leads/page",
]);
const prerender = JSON.parse(await readFile(join(build, "prerender-manifest.json"), "utf8"));
assert.equal(prerender.routes["/rep-leads"], undefined, "Lead pages must read runtime configuration and cookies");
assert.equal(prerender.routes["/lead-management"], undefined, "Allocator workspace must read cookies for every request");
assert.deepEqual(await readdir(join(root, "rep-app", "public")), ["yello-energy-group-logo.jpg"]);
await scanAssets(join(build, "static"));

for (const [path, firstWriteOrAuthRead] of [
  ["supabase/migrations/20261126160000_rep_signin.sql", /\bcreate schema\b/i],
  ["supabase/fixtures/rep-signin.sql", /\bfrom auth\.users\b/i],
  ["supabase/tests/rep-signin-inactive.sql", /\bfrom public\.yello_rep_memberships\b/i],
  ["supabase/migrations/20261127010000_lead_allocation.sql", /\balter table\b/i],
  ["supabase/fixtures/lead-allocation.sql", /\binsert into\b/i],
  ["supabase/fixtures/lead-allocation-manager.sql", /\bfrom auth\.users\b/i],
  ["supabase/tests/lead-allocation.sql", /\bfrom yello_rep_private\.allocator_grants\b/i],
  ["supabase/tests/lead-allocation-race.sql", /\bfrom yello_rep_private\.allocator_grants\b/i],
]) {
  const sql = await readFile(join(root, path), "utf8");
  const guard = sql.search(/\(select system_identifier from pg_catalog\.pg_control_system\(\)\)\s+is distinct from 7707768362984748398::bigint/i);
  assert.ok(guard >= 0 && guard < sql.search(firstWriteOrAuthRead), `${path} must check the database cluster before using project data`);
}

await withNext("sb_publishable_http_test", async ({ origin, request }) => {
  const post = (path, options = {}) => request(`/api/session/${path}`, { method: "POST", headers: { origin }, ...options });
  const signIn = (user, password) => post("sign-in", { body: credentials(user, password) });
  const signOut = (cookie) => post("sign-out", { headers: { origin, cookie } });
  const record = (path, cookie) => request(path, { headers: cookie ? { cookie } : {} }).then(noStore);

  const signInPage = await record("/?preview=1&rep=Jack");
  assert.equal(signInPage.headers.get("referrer-policy"), "strict-origin");
  assert.match(await signInPage.text(), /Sign in to Yello Sales/);
  assert.equal((await record("/rep-leads?preview=1&role=manager")).headers.get("location"), "/");
  assert.equal((await record("/rep-leads/PL-TEST-001")).headers.get("location"), "/");
  assert.equal((await request("/rep-leads?preview=1", { headers: { host: "preview.test" } })).headers.get("location"), "/");
  await protectedRoutes(request);

  assert.equal((await post("sign-in", { body: credentials("a"), headers: { origin: "https://preview.test" } })).status, 403);
  assert.equal((await post("sign-in", { body: credentials("a"), headers: {} })).status, 403);
  for (const response of [await signIn("a", "wrong password"), await signIn("inactive")]) {
    assert.equal(response.headers.get("location"), "/?session=denied");
    assert.equal(response.headers.get("set-cookie"), null);
  }

  const login = noStore(await signIn("a"));
  assert.equal(login.status, 303);
  assert.equal(login.headers.get("location"), "/rep-leads");
  assert.doesNotMatch(login.headers.get("set-cookie"), /;\s*Secure/i);
  assert.equal(await login.text(), "");
  const cookie = sessionCookie(login);
  assert.equal((await record("/", cookie)).headers.get("location"), "/rep-leads");
  const list = await (await record("/rep-leads?rep=b&role=manager", cookie)).text();
  for (const text of ["Test Sales Rep A", "Test Client A", "PL-TEST-001", "Review the enquiry", "View Lead"]) assert.ok(list.includes(text));
  assert.doesNotMatch(list, new RegExp(`${forbiddenText.source}|Test Client B|PL-TEST-002`));
  const detail = await (await record("/rep-leads/PL-TEST-001", cookie)).text();
  assert.match(detail, /Test Client A/);
  assert.match(detail, /Review the enquiry/);
  assert.doesNotMatch(detail, forbiddenText);
  assert.equal((await record("/rep-leads/PL-TEST-002", cookie)).status, 404);
  assert.equal((await record("/rep-leads/PL-TEST-001%2CPL-TEST-002", cookie)).status, 404);
  const other = sessionCookie(await signIn("b"));
  assert.match(await (await record("/rep-leads", other)).text(), /Test Client B/);
  assert.equal((await record("/rep-leads/PL-TEST-001", other)).status, 404);
  await protectedRoutes(request, cookie);

  const managerLogin = noStore(await signIn(managerEmail));
  assert.equal(managerLogin.headers.get("location"), "/lead-management");
  const manager = sessionCookie(managerLogin);
  const selected = `/lead-management?lead=${allocationId}`;
  const assign = (session, body = assignmentBody(), requestOrigin = origin) => request(allocationPath, {
    method: "POST",
    headers: { origin: requestOrigin, ...(session ? { cookie: session } : {}) },
    body,
  });
  assert.equal((await record("/lead-management")).headers.get("location"), "/");
  assert.equal((await assign(null)).headers.get("location"), "/");
  assert.equal((await assign(cookie)).status, 403);
  assert.equal((await assign(manager, assignmentBody(), "https://preview.test")).status, 403);
  assert.equal((await record("/lead-management?role=manager&preview=1", cookie)).status, 404);
  assert.equal((await record("/", manager)).headers.get("location"), "/lead-management");
  assert.equal((await record("/rep-leads", manager)).status, 404);
  assert.equal((await record("/rep-leads/PL-TEST-001", manager)).status, 404);
  const dual = await signIn("dual");
  assert.equal(dual.headers.get("location"), "/rep-leads");
  assert.equal((await record(selected, sessionCookie(dual))).status, 404);

  const queue = await (await record("/lead-management", manager)).text();
  for (const label of [managerName, "Unassigned leads", allocationClient, allocationId, "Awaiting assignment", "Allocate lead"]) {
    assert.ok(queue.includes(label));
  }
  assert.doesNotMatch(queue, new RegExp(`${forbiddenText.source}|Test Client A|Test Client B|Assign to a rep|${repAId}|${managerEmail}`));
  const form = await (await record(selected, manager)).text();
  for (const label of ["Assign to a rep", "Test Sales Rep A", "Test Sales Rep B", "Handover note", "Contact deadline",
    "AEST (UTC+10)", "AEDT (UTC+11)", 'name="expected_status" value="New Lead"']) assert.ok(form.includes(label), label);
  assert.doesNotMatch(form, new RegExp(`${forbiddenText.source}|${inactiveRepId}|${managerEmail}`));
  const noChoices = sessionCookie(await signIn("nochoices"));
  const noChoicesPage = await (await record(selected, noChoices)).text();
  assert.match(noChoicesPage, /No active reps are available/);
  assert.doesNotMatch(noChoicesPage, /action="\/api\/lead-management\/assign"/);
  const allocationOutage = sessionCookie(await signIn("allocationdown"));
  assert.match(await (await record(selected, allocationOutage)).text(), /Lead Management is temporarily unavailable/);
  assert.equal((await assign(allocationOutage)).headers.get("location"), `/lead-management?allocation=unavailable&lead=${allocationId}`);
  const revoked = sessionCookie(await signIn("managerrevoked"));
  assert.equal((await record(selected, revoked)).headers.get("location"), "/?session=expired");
  assert.equal((await assign(revoked)).headers.get("location"), "/?session=expired");
  const previousDeployment = sessionCookie(await signIn("olddeployment"));
  assert.match(await (await record("/rep-leads", previousDeployment)).text(), /Test Client A/);

  for (const rep of [cookie, other]) {
    assert.doesNotMatch(await (await record("/rep-leads", rep)).text(), new RegExp(`${allocationId}|Assigned to you`));
    assert.equal((await record(`/rep-leads/${allocationId}`, rep)).status, 404);
  }
  for (const overrides of [
    { rep_id: "" }, { rep_id: "bad-id" }, { handover_note: " \t\r\n " }, { handover_note: "x".repeat(501) },
    { expected_status: "Invalid" }, { contact_due: "2027-02-30T16:00" },
    { contact_due: "2027-06-02T16:00" }, { contact_due: "2027-10-03T02:30", sydney_offset: "+10:00" },
    { contact_due: "" }, { sydney_offset: "" }, { owner: "untrusted" },
  ]) {
    assert.match((await assign(manager, assignmentBody(overrides))).headers.get("location"), /allocation=invalid/);
  }
  const repeatedField = assignmentBody();
  repeatedField.append("rep_id", repAId);
  assert.match((await assign(manager, repeatedField)).headers.get("location"), /allocation=invalid/);
  assert.match((await assign(manager, assignmentBody({ handover_note: "x".repeat(9_000) }))).headers.get("location"), /allocation=invalid/);
  assert.match((await assign(manager, assignmentBody({ rep_id: inactiveRepId }))).headers.get("location"), /allocation=rep-unavailable/);
  assert.equal((await assign(manager, assignmentBody({ expected_status: "Nurture" }))).headers.get("location"),
    "/lead-management?allocation=stale");

  const invalidDeadline = noStore(await request(allocationPath, {
    method: "POST",
    headers: { origin, cookie: manager, accept: "application/json" },
    body: assignmentBody({ contact_due: "2027-06-10T13:00" }),
  }));
  assert.equal(invalidDeadline.status, 422);
  assert.equal(invalidDeadline.headers.get("location"), null);
  const fieldError = await invalidDeadline.json();
  assert.deepEqual(Object.keys(fieldError).sort(), ["field", "message"]);
  assert.equal(fieldError.field, "sydney_offset");
  assert.match(fieldError.message, /Sydney time zone/);

  const correctionNote = 'Call <QA> & confirm.';
  const retryForm = noStore(await request(allocationPath, {
    method: "POST", headers: { origin, cookie: manager, accept: "text/html" },
    body: assignmentBody({ handover_note: correctionNote, contact_due: "2027-06-10T13:00" }),
  }));
  assert.equal(retryForm.status, 422);
  assert.equal(retryForm.headers.get("location"), null);
  const html = await retryForm.text();
  assert.ok(html.includes("Call &lt;QA&gt; &amp; confirm."));
  assert.ok(html.includes(`value="${repAId}" selected`));
  assert.ok(html.includes('name="sydney_offset" aria-invalid="true"'));
  assert.ok(html.includes('value="2027-06-10T13:00"'));
  for (const [cookie, expectedCount] of [[manager, 2], [noChoices, 0]]) {
    const refreshed = await request(allocationPath, {
      method: "POST", headers: { origin, cookie, accept: "application/json" },
      body: assignmentBody({ rep_id: inactiveRepId }),
    });
    assert.equal(refreshed.status, 422);
    const feedback = await refreshed.json();
    assert.equal(feedback.field, "rep_id");
    assert.equal(feedback.reps.length, expectedCount);
    assert.ok(feedback.reps.every((rep) => rep.user_id !== inactiveRepId));
    assert.doesNotMatch(JSON.stringify(feedback), forbiddenText);
  }

  const race = await Promise.all([assign(manager), assign(manager)]);
  assert.deepEqual(race.map((response) => noStore(response).headers.get("location")).sort(),
    ["/lead-management?allocation=assigned", "/lead-management?allocation=stale"]);
  const saved = await (await record("/lead-management?allocation=assigned", manager)).text();
  assert.match(saved, /Lead assigned to the selected rep/);
  assert.match(saved, /There are no unassigned leads/);
  assert.doesNotMatch(saved, new RegExp(`${allocationId}|${allocationClient}`));
  const allocated = await (await record("/rep-leads", cookie)).text();
  assert.match(allocated, /Assigned to you/);
  assert.match(allocated, /Test Client A/);
  assert.match(allocated, /Test Allocation Prospect/);
  const allocatedDetail = await (await record(`/rep-leads/${allocationId}`, cookie)).text();
  for (const label of ["Assigned to you on", "Call the synthetic prospect.", "New Lead", "Contact deadline"]) {
    assert.ok(allocatedDetail.includes(label), label);
  }
  const autumnDeadline = deadlineLabel(allocatedDetail, "2027-04-03T15:30:00+00:00");
  for (const label of ["4 Apr 2027", "2:30", "AEDT"]) assert.ok(autumnDeadline.includes(label), label);
  assert.doesNotMatch(allocatedDetail, new RegExp(`${forbiddenText.source}|${managerName}|${managerEmail}|${repAId}`));
  assert.doesNotMatch(await (await record("/rep-leads", other)).text(), new RegExp(`${allocationId}|Assigned to you`));
  assert.equal((await record(`/rep-leads/${allocationId}`, other)).status, 404);
  assert.equal((await signOut(manager)).headers.get("location"), "/");
  assert.equal((await record(selected, manager)).headers.get("location"), "/?session=expired");
  assert.equal((await assign(manager)).headers.get("location"), "/?session=expired");

  const empty = sessionCookie(await signIn("empty"));
  assert.match(await (await record("/rep-leads", empty)).text(), /You have no assigned leads/);
  const unavailable = sessionCookie(await signIn("unavailable"));
  const unavailableBody = await (await record("/rep-leads", unavailable)).text();
  assert.match(unavailableBody, /Assigned leads are temporarily unavailable/);
  assert.doesNotMatch(unavailableBody, /You have no assigned leads/);

  const membershipOutage = sessionCookie(await signIn("membershipoutage"));
  for (const path of ["/", "/rep-leads", "/rep-leads/PL-TEST-001"]) {
    const body = await (await record(path, membershipOutage)).text();
    assert.match(body, /action="\/api\/session\/sign-out"/, `Sign-out remains available on ${path}`);
    assert.doesNotMatch(body, /Test Sales Rep Membership Outage|Test Client A/);
  }
  assert.equal((await signOut(membershipOutage)).headers.get("location"), "/");

  assert.equal((await post("sign-out", { headers: { origin: "https://preview.test", cookie } })).status, 403);
  assert.equal((await record("/rep-leads", cookie)).status, 200);
  const logout = noStore(await signOut(cookie));
  assert.equal(logout.status, 303);
  assert.equal(logout.headers.get("location"), "/");
  clearsSession(logout);
  assert.equal((await record("/rep-leads/PL-TEST-001", cookie)).headers.get("location"), "/?session=expired");
  assert.equal((await record("/rep-leads", other)).status, 200);

  const retry = sessionCookie(await signIn("retry"));
  const failedLogout = await signOut(retry);
  assert.equal(failedLogout.headers.get("location"), "/?session=sign-out-unavailable");
  assert.equal(failedLogout.headers.get("set-cookie"), null);
  assert.match(await (await record("/?session=sign-out-unavailable", retry)).text(), /Retry sign-out/);
  assert.equal((await signOut(retry)).headers.get("location"), "/");

  const lostLogout = sessionCookie(await signIn("lostlogout"));
  const lost = await signOut(lostLogout);
  assert.equal(lost.headers.get("location"), "/?session=sign-out-unavailable");
  assert.equal(lost.headers.get("set-cookie"), null);
  for (const gone of [lostLogout, sessionCookie(await signIn("providerexpired"))]) {
    const terminal = await signOut(gone);
    assert.equal(terminal.headers.get("location"), "/?session=expired");
    clearsSession(terminal);
  }

  const expiringLogin = await signIn("expiry");
  const expiring = sessionCookie(expiringLogin);
  const marker = sessionMarker(expiringLogin);
  assert.ok(expiringLogin.headers.getSetCookie().some((value) => value.startsWith(`${marker};`) &&
    Number(value.match(/Max-Age=(\d+)/i)?.[1]) > 5));
  assert.equal((await signOut(expiring)).headers.get("location"), "/?session=sign-out-unavailable");
  await delay(5_100);
  for (const staleCookie of [expiring, marker, ""]) {
    const expiredLogout = await signOut(staleCookie);
    assert.equal(expiredLogout.headers.get("location"), "/?session=expired");
    clearsSession(expiredLogout);
  }
  assert.match(await (await record("/?session=expired")).text(), /Session expired\. Sign in again\./);
  assert.equal((await record("/rep-leads", expiring)).headers.get("location"), "/?session=expired");
  assert.equal((await record("/rep-leads", marker)).headers.get("location"), "/?session=expired");
  assert.equal((await record("/rep-leads/PL-TEST-001", marker)).headers.get("location"), "/?session=expired");
  assert.match(await (await record("/", marker)).text(), /Session expired\. Sign in again\./);

  const failedSignInNotices = await Promise.all([
    ["a", "wrong password", "denied"],
    ["grantoutage", "mock password", "unavailable"],
  ].map(async ([user, password, notice]) => {
    const attempt = await post("sign-in", { body: credentials(user, password), headers: { origin, cookie: marker } });
    const location = attempt.headers.get("location");
    assert.equal(location, `/?session=${notice}`);
    assert.equal(attempt.headers.get("set-cookie"), null);
    const html = await (await record(location, marker)).text();
    return html.match(/role="alert">([^<]*)<\/p>/)?.[1];
  }));
  assert.deepEqual(failedSignInNotices, [
    "Unable to sign in with those details.",
    "Sign-in is temporarily unavailable.",
  ]);

});

for (const [wallTime, instant, display] of [
  ["2027-06-10T13:00", "2027-06-10T03:00:00+00:00", /10 Jun(?:e)? 2027/],
  ["2027-04-04T02:30", "2027-04-03T16:30:00+00:00", /4 Apr 2027/],
]) {
  await withNext("sb_publishable_http_test", async ({ origin, request }) => {
    const signIn = (user) => request("/api/session/sign-in", { method: "POST", headers: { origin }, body: credentials(user) });
    const manager = sessionCookie(await signIn(managerEmail));
    const rep = sessionCookie(await signIn("a"));
    const note = `${"a".repeat(250)}\n${"b".repeat(249)}`;
    const response = await request(allocationPath, {
      method: "POST",
      headers: { origin, cookie: manager },
      body: assignmentBody({ handover_note: note.replace("\n", "\r\n"), contact_due: wallTime, sydney_offset: "+10:00" }),
    });
    assert.equal(response.headers.get("location"), "/lead-management?allocation=assigned");
    const details = await (await request(`/rep-leads/${allocationId}`, { headers: { cookie: rep } })).text();
    const deadline = deadlineLabel(details, instant);
    assert.match(deadline, /AEST/);
    assert.match(deadline, display);
    assert.ok(details.includes(note));
  });
}

await withNext("sb_secret_mock_rejected", async ({ origin, request }) => {
  assert.match(await (await request("/?preview=1")).text(), /Sign-in is temporarily unavailable/);
  assert.doesNotMatch(await (await request("/rep-leads?preview=1")).text(), forbiddenText);
  const login = await request("/api/session/sign-in", { method: "POST", headers: { origin }, body: credentials("a") });
  assert.equal(login.headers.get("location"), "/?session=unavailable");
  assert.equal(login.headers.get("set-cookie"), null);
});

await withNext("sb_publishable_http_test", async ({ publicOrigin, request }) => {
  const login = noStore(await request("/api/session/sign-in", {
    method: "POST",
    headers: { origin: publicOrigin, "x-forwarded-proto": "https" },
    body: credentials("a"),
  }));
  assert.equal(login.status, 303);
  sessionCookie(login);
  sessionMarker(login);
  assert.ok(login.headers.getSetCookie().every((value) => /;\s*Secure/i.test(value)));
}, true);

async function checkRestoredSalesPage(page, protectedContent, destination) {
  await protectedContent.waitFor();
  const url = page.url();
  const [reload, visibility] = await Promise.all([
    page.waitForResponse((response) => response.url() === url && response.request().isNavigationRequest(), { timeout: 15000 }),
    page.evaluate(() => {
      const visibility = () => getComputedStyle(document.querySelector(".workspace")).visibility;
      const initial = visibility();
      dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true }));
      const departing = visibility();
      dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true }));
      return [initial, departing, visibility()];
    }),
  ]);
  assert.equal(reload.request().method(), "GET");
  assert.deepEqual(visibility, ["visible", "hidden", "hidden"]);
  await destination.waitFor();
}

async function checkBackAfterRetirement(page, origin, request) {
  const detail = page.getByRole("heading", { name: "Test Client A" });
  await detail.waitFor();
  const url = page.url();
  const marker = "Rep fixture persisted visibility: ";
  const restored = Promise.withResolvers();
  let restoredVisibility;
  const observe = (message) => {
    if (message.text().startsWith(marker)) {
      restoredVisibility = message.text().slice(marker.length);
      restored.resolve();
    }
  };
  const release = Promise.withResolvers();
  const navigation = (request) => request.url() === url && request.isNavigationRequest();
  const holdNavigation = async (route) => {
    await release.promise;
    await route.continue();
  };
  page.on("console", observe);
  try {
    await page.evaluate((marker) => {
      window.addEventListener("pageshow", (event) => {
        if (event.persisted) console.log(marker + getComputedStyle(document.querySelector(".workspace")).visibility);
      });
    }, marker);
    await page.goto(origin + "/rep-leads", { timeout: 15000 });
    const browserCredential = async () => (await page.context().cookies(origin)).find((cookie) => cookie.name === accessCookieName);
    const cookie = await browserCredential();
    assert.ok(cookie);
    const credential = cookie.name + "=" + cookie.value;
    const logout = await request("/api/session/sign-out", {
      method: "POST", headers: { origin, cookie: credential }, signal: AbortSignal.timeout(10000),
    });
    assert.equal(logout.status, 303);
    assert.equal(logout.headers.get("location"), "/");
    clearsSession(logout);
    assert.ok((await browserCredential())?.value === cookie.value, "Server retirement must leave the browser cookie in place for Back.");

    await page.route(url, holdNavigation, { times: 1 });
    const revalidation = page.waitForRequest(navigation, { timeout: 15000 })
      .then(async (request) => {
        assert.equal(request.method(), "GET");
        await Promise.race([restored.promise, delay(300)]);
        if (restoredVisibility !== undefined) assert.equal(restoredVisibility, "hidden");
        return request;
      }).finally(release.resolve);
    const [backRequest] = await Promise.all([revalidation, page.goBack({ waitUntil: "commit", timeout: 20000 })]);
    const cookies = await backRequest.headerValue("cookie");
    assert.ok(cookies?.split(/;\s*/).includes(credential), "Back must revalidate with the retired browser credential.");
    await page.waitForURL(origin + "/?session=expired", { timeout: 15000 });
    await page.getByRole("heading", { name: "Sign in to Yello Sales" }).waitFor({ timeout: 15000 });
    assert.equal(await detail.count(), 0);
    if (restoredVisibility !== undefined) assert.equal(restoredVisibility, "hidden");
    console.log(restoredVisibility === undefined
      ? "Edge Back used a fresh navigation and the server denied the retired Rep session."
      : "Edge Back restored the Rep document masked and the server denied the retired session.");
  } finally {
    release.resolve();
    page.off("console", observe);
    await page.unroute(url, holdNavigation);
  }
}

async function checkBrowser(origin, allocationOrigin, nativeOrigin, request) {
  const require = createRequire(import.meta.url);
  const candidates = ["playwright", "playwright-core"];
  if (process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES) {
    candidates.push(join(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES, "playwright-core"));
  }
  const playwright = candidates.map((name) => {
    try { return require(name); } catch { return undefined; }
  }).find(Boolean);
  if (!playwright) throw new Error("Install Playwright to run browser acceptance");
  const bundledChromium = await access(playwright.chromium.executablePath()).then(() => true, () => false);
  const systemChromium = bundledChromium ? undefined : await access("/usr/lib/chromium/chromium").then(() => "/usr/bin/chromium", () => undefined);
  const profile = await mkdtemp(join(tmpdir(), "yello-rep-browser-"));
  const open = async (javaScriptEnabled = true) => {
    const context = await playwright.chromium.launchPersistentContext(profile, {
      javaScriptEnabled,
      executablePath: process.env.YELLO_TEST_CHROMIUM ?? systemChromium,
      headless: true,
      ignoreDefaultArgs: ["--disable-back-forward-cache"],
    });
    context.setDefaultTimeout(30000);
    context.setDefaultNavigationTimeout(30000);
    return context;
  };

  let context;
  let failure;
  try {
    context = await open();
    let page = context.pages()[0];
    await page.goto(origin);
    const fixtureKey = "yello-rep-lead-workspace-v1";
    await page.evaluate((key) => localStorage.setItem(key, "untouched fixture"), fixtureKey);
    const signIn = async (email) => {
      await page.getByLabel("Email").fill(email);
      await page.getByLabel("Password").fill("mock password");
      await page.getByRole("button", { name: "Sign in", exact: true }).click();
      await page.getByRole("heading", { name: "My Lead Management" }).waitFor();
    };
    await signIn("a@example.invalid");
    assert.ok((await context.cookies()).find((cookie) => cookie.name === accessCookieName)?.expires > Date.now() / 1_000);
    await context.close();
    context = await open();
    page = context.pages()[0];
    await page.goto(origin);
    const listHeading = page.getByRole("heading", { name: "My Lead Management" });
    await checkRestoredSalesPage(page, listHeading, listHeading);
    await page.getByRole("link", { name: "View lead for Test Client A" }).click();
    const detailHeading = page.getByRole("heading", { name: "Test Client A" });
    await detailHeading.waitFor();
    const retainedDetail = await context.newPage();
    await retainedDetail.goto(page.url());
    await page.getByRole("button", { name: "Sign out", exact: true }).click();
    await page.getByRole("heading", { name: "Sign in to Yello Sales" }).waitFor();
    assert.deepEqual(await page.evaluate(() => [Object.entries(localStorage), Object.entries(sessionStorage)]), [[[fixtureKey, "untouched fixture"]], []]);
    assert.equal((await context.cookies()).some((cookie) => [accessCookieName, markerCookieName].includes(cookie.name)), false);
    await page.goBack();
    assert.equal(await detailHeading.isVisible(), false);
    await page.getByRole("heading", { name: "Sign in to Yello Sales" }).waitFor();
    const retainedHeading = retainedDetail.getByRole("heading", { name: "Test Client A" });
    await checkRestoredSalesPage(retainedDetail, retainedHeading, retainedDetail.getByRole("heading", { name: "Sign in to Yello Sales" }));
    assert.equal(await retainedHeading.count(), 0);
    await retainedDetail.close();
    await page.goto(`${origin}/rep-leads/PL-TEST-001`);
    await page.getByRole("heading", { name: "Sign in to Yello Sales" }).waitFor();

    await signIn("a@example.invalid");
    await page.getByRole("link", { name: "View lead for Test Client A" }).click();
    await checkBackAfterRetirement(page, origin, request);

    await signIn("expiry@example.invalid");
    const deadline = Date.now() + 8_000;
    while ((await context.cookies()).some((cookie) => cookie.name === accessCookieName)) {
      assert.ok(Date.now() < deadline, "The browser did not expire the access cookie");
      await delay(100);
    }
    assert.ok((await context.cookies()).some((cookie) => cookie.name === markerCookieName));
    await page.goto(`${origin}/rep-leads`);
    assert.equal(await page.getByRole("alert").filter({ hasText: "Session expired. Sign in again." }).textContent(), "Session expired. Sign in again.");
    await checkAllocationBrowser(page, allocationOrigin, true);
    await context.clearCookies();
    await context.close();
    context = await open(false);
    await checkAllocationBrowser(context.pages()[0], nativeOrigin);
  } catch (error) {
    failure = error;
  } finally {
    await context?.close().catch((error) => { failure ??= error; });
    await rm(profile, { recursive: true, force: true, maxRetries: 6, retryDelay: 250 }).catch((error) => { failure ??= error; });
  }
  if (failure) throw failure;
}

async function checkAllocationBrowser(page, origin, checkRestoration = false) {
  const signIn = async (email, heading) => {
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Password").fill("mock password");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.getByRole("heading", { name: heading, exact: true }).waitFor();
  };
  const signOut = async () => {
    await page.getByRole("button", { name: "Sign out", exact: true }).click();
    await page.getByRole("heading", { name: "Sign in to Yello Sales" }).waitFor();
  };
  await page.goto(origin);
  await signIn(managerEmail, "Lead Management");
  if (checkRestoration) {
    const allocatorHeading = page.getByRole("heading", { name: "Lead Management", exact: true });
    await checkRestoredSalesPage(page, allocatorHeading, allocatorHeading);
  }
  await page.getByRole("link", { name: `Allocate lead for ${allocationClient}` }).click();
  await page.getByRole("heading", { name: "Assign to a rep" }).waitFor();
  const rep = page.locator('select[name="rep_id"]');
  const note = page.getByLabel("Handover note");
  const date = page.getByLabel("Sydney date and time");
  const offset = page.getByLabel("Sydney time zone");
  await rep.selectOption({ label: "Test Sales Rep A" });
  await note.fill("Call the synthetic prospect.");
  await date.fill("2027-06-10T13:00");
  await offset.selectOption("+11:00");
  await page.getByRole("button", { name: "Assign lead" }).click();
  await page.getByRole("alert").filter({ hasText: /Sydney time zone/ }).waitFor();
  assert.equal(await offset.getAttribute("aria-invalid"), "true");
  assert.equal(await rep.inputValue(), repAId);
  assert.equal(await note.inputValue(), "Call the synthetic prospect.");
  assert.equal(await date.inputValue(), "2027-06-10T13:00");
  assert.equal(await offset.inputValue(), "+11:00");
  assert.doesNotMatch(page.url(), new RegExp(`${repAId}|handover_note|Call`));
  await offset.selectOption("+10:00");
  await page.getByRole("button", { name: "Assign lead" }).click();
  await page.getByText("Lead assigned to the selected rep.").waitFor();
  await page.getByText("There are no unassigned leads.").waitFor();
  await signOut();

  await signIn("a@example.invalid", "My Lead Management");
  await page.getByRole("link", { name: `View lead for ${allocationClient}` }).click();
  await page.getByText("Call the synthetic prospect.").waitFor();
  await page.getByText("Assigned to you on", { exact: false }).waitFor();
  assert.match(await page.locator('time[datetime="2027-06-10T03:00:00+00:00"]').textContent(), /AEST/);
  await signOut();

  await signIn("b@example.invalid", "My Lead Management");
  assert.equal(await page.getByText(allocationClient).count(), 0);
  assert.equal((await page.goto(`${origin}/rep-leads/${allocationId}`)).status(), 404);
}

if (runBrowser) {
  await withNext("sb_publishable_http_test", ({ origin, request }) =>
    withNext("sb_publishable_http_test", ({ origin: allocationOrigin }) =>
      withNext("sb_publishable_http_test", ({ origin: nativeOrigin }) => checkBrowser(origin, allocationOrigin, nativeOrigin, request))));
}

console.log("Restricted production routes, assets and mock sessions passed.");
console.log(runBrowser ? "Browser acceptance passed." : "Browser acceptance requires --browser and a working Chromium installation.");
