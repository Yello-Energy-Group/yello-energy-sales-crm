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
const forbiddenText = /Demo Residential|repPreviewLeads|Direct Supplier Cost|Full GP Price|Rep GP Price|Minimum GP Price|MOCK_REFRESH_DO_NOT_RETAIN|MOCK_FORBIDDEN/;

async function withNext(key, check, https = false) {
  const socket = createServer().listen(0, "127.0.0.1");
  await once(socket, "listening");
  const { port } = socket.address();
  await new Promise((resolve) => socket.close(resolve));
  const origin = `http://127.0.0.1:${port}`;
  const publicOrigin = https ? `https://127.0.0.1:${port}` : origin;
  const server = spawn(process.execPath, [
    "--import", join(root, "scripts", "mock-rep-supabase.mjs"),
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
  const header = response.headers.get("set-cookie") ?? "";
  assert.match(header, /^yello_rep_session=[^;]+/);
  assert.match(header, /HttpOnly/i);
  assert.match(header, /SameSite=Lax/i);
  assert.match(header, /Path=\//i);
  assert.match(header, /Max-Age=[1-9]\d*/i);
  assert.doesNotMatch(header, forbiddenText);
  return header.split(";")[0];
}

function credentials(user, password = "mock password") {
  return new URLSearchParams({ email: `${user}@example.invalid`, password });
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
      assert.doesNotMatch(await readFile(path, "utf8"), new RegExp(`${forbiddenText.source}|PL-TEST-001|PL-TEST-002|yello_rep_memberships|sb_publishable_http_test`), path);
    }
  }
}

const appPaths = JSON.parse(await readFile(join(build, "server", "app-paths-manifest.json"), "utf8"));
assert.deepEqual(Object.keys(appPaths).filter((path) => !path.startsWith("/_")).sort(), [
  "/api/session/sign-in/route", "/api/session/sign-out/route", "/page", "/rep-leads/[id]/page", "/rep-leads/page",
]);
const prerender = JSON.parse(await readFile(join(build, "prerender-manifest.json"), "utf8"));
assert.equal(prerender.routes["/rep-leads"], undefined, "Lead pages must read runtime configuration and cookies");
assert.deepEqual(await readdir(join(root, "rep-app", "public")), ["yello-energy-group-logo.jpg"]);
await scanAssets(join(build, "static"));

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

  const empty = sessionCookie(await signIn("empty"));
  assert.match(await (await record("/rep-leads", empty)).text(), /You have no assigned leads/);
  const unavailable = sessionCookie(await signIn("unavailable"));
  const unavailableBody = await (await record("/rep-leads", unavailable)).text();
  assert.match(unavailableBody, /Assigned leads are temporarily unavailable/);
  assert.doesNotMatch(unavailableBody, /You have no assigned leads/);

  assert.equal((await post("sign-out", { headers: { origin: "https://preview.test", cookie } })).status, 403);
  assert.equal((await record("/rep-leads", cookie)).status, 200);
  const logout = noStore(await signOut(cookie));
  assert.equal(logout.status, 303);
  assert.equal(logout.headers.get("location"), "/");
  assert.match(logout.headers.get("set-cookie"), /Max-Age=0/i);
  assert.equal((await record("/rep-leads/PL-TEST-001", cookie)).headers.get("location"), "/?session=expired");
  assert.equal((await record("/rep-leads", other)).status, 200);

  const retry = sessionCookie(await signIn("retry"));
  const failedLogout = await signOut(retry);
  assert.equal(failedLogout.headers.get("location"), "/?session=sign-out-unavailable");
  assert.equal(failedLogout.headers.get("set-cookie"), null);
  assert.match(await (await record("/?session=sign-out-unavailable", retry)).text(), /Retry sign-out/);
  assert.equal((await signOut(retry)).headers.get("location"), "/");

  const expiring = sessionCookie(await signIn("expiry"));
  assert.equal((await signOut(expiring)).headers.get("location"), "/?session=sign-out-unavailable");
  await delay(5_100);
  for (const staleCookie of [expiring, ""]) {
    const expiredLogout = await signOut(staleCookie);
    assert.equal(expiredLogout.headers.get("location"), "/?session=expired");
    assert.match(expiredLogout.headers.get("set-cookie"), /Max-Age=0/i);
  }
  assert.match(await (await record("/?session=expired")).text(), /Session expired\. Sign in again\./);
  assert.equal((await record("/rep-leads", expiring)).headers.get("location"), "/?session=expired");

  if (runBrowser) await checkBrowser(origin);
});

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
  assert.match(login.headers.get("set-cookie"), /;\s*Secure/i);
}, true);

async function checkBrowser(origin) {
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
  const open = () => playwright.chromium.launchPersistentContext(profile, {
    executablePath: process.env.YELLO_TEST_CHROMIUM ?? systemChromium,
    headless: true,
    ignoreDefaultArgs: ["--disable-back-forward-cache"],
  });

  let context;
  try {
    context = await open();
    let page = context.pages()[0];
    await page.goto(origin);
    const fixtureKey = "yello-rep-lead-workspace-v1";
    await page.evaluate((key) => localStorage.setItem(key, "untouched fixture"), fixtureKey);
    await page.getByLabel("Email").fill("a@example.invalid");
    await page.getByLabel("Password").fill("mock password");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.getByRole("heading", { name: "My Lead Management" }).waitFor();
    assert.ok((await context.cookies()).find((cookie) => cookie.name === "yello_rep_session")?.expires > Date.now() / 1_000);
    await context.close();
    context = await open();
    page = context.pages()[0];
    await page.goto(origin);
    await page.getByRole("link", { name: "View lead for Test Client A" }).click();
    await page.getByRole("heading", { name: "Test Client A" }).waitFor();
    await page.getByRole("button", { name: "Sign out", exact: true }).click();
    await page.getByRole("heading", { name: "Sign in to Yello Sales" }).waitFor();
    assert.deepEqual(await page.evaluate(() => [Object.entries(localStorage), Object.entries(sessionStorage)]), [[[fixtureKey, "untouched fixture"]], []]);
    assert.equal((await context.cookies()).some((cookie) => cookie.name === "yello_rep_session"), false);
    await page.goBack();
    assert.equal(await page.getByRole("heading", { name: "Test Client A" }).count(), 0);
    await page.goto(`${origin}/rep-leads/PL-TEST-001`);
    await page.getByRole("heading", { name: "Sign in to Yello Sales" }).waitFor();
  } finally {
    await context?.close();
    await rm(profile, { recursive: true, force: true });
  }
}

console.log("Restricted production routes, assets and mock sessions passed.");
console.log(runBrowser ? "Browser acceptance passed." : "Browser acceptance requires --browser and a working Chromium installation.");
