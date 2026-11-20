const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { chromium } = require(require.resolve("playwright", { paths: [process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES] }));

const origin = process.env.YELLO_PILOT_APP_ORIGIN;
const first = "13555686638";
const second = "13555762598";
const repA = "10000000-0000-0000-0000-000000000002";
const repB = "10000000-0000-0000-0000-000000000003";
const run = "20000000-0000-0000-0000-000000000001";

async function navigate(page, path, isPrivate = false) {
  const response = await page.goto(`${origin}${path}`);
  assert.equal(response.status(), 200);
  if (isPrivate) assert.match(response.headers()["cache-control"], /private.*no-store|no-store.*private/);
}

async function submit(page, label) {
  const response = page.waitForResponse((result) => result.request().method() === "POST" && result.url().includes("/api/lead-pilot/"));
  await page.getByRole("button", { name: label, exact: true }).click();
  const posted = await response;
  assert.equal(posted.status(), 303);
  assert.match(posted.headers()["cache-control"], /private.*no-store/);
  await page.waitForLoadState();
  return posted;
}

async function signIn(page, email, password = "mock-password-canary") {
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  return submit(page, "Sign in");
}

async function observeStorage(context, events) {
  await context.exposeBinding("recordStorageAccess", ({ page }, name) => {
    if (/\/(rep-leads|lead-management)(\?|$)/.test(page.url())) events.push(name);
  });
  await context.addInitScript(() => {
    for (const name of ["localStorage", "sessionStorage"]) {
      const storage = window[name];
      const proto = Object.getPrototypeOf(storage);
      const get = Object.getOwnPropertyDescriptor(window, name).get;
      Object.defineProperty(window, name, { get() { void window.recordStorageAccess(name); return get.call(this); } });
      for (const method of ["getItem", "setItem", "removeItem", "clear", "key"]) {
        const original = proto[method];
        proto[method] = function (...args) { void window.recordStorageAccess(method); return original.apply(this, args); };
      }
    }
  });
}

async function hosted(browser) {
  const context = await browser.newContext();
  const events = [];
  await observeStorage(context, events);
  const page = await context.newPage();
  await navigate(page, "/lead-management", true);
  await page.getByRole("heading", { name: "Lead Management", exact: true }).waitFor();
  for (let attempt = 0; attempt < 3; attempt++) {
    const response = await signIn(page, "manager@example.invalid", "bad-password-canary");
    assert.equal(await response.headerValue("set-cookie"), null);
    await page.getByText(attempt === 2 ? "Too many sign-in attempts." : "Sign-in failed.", { exact: false }).waitFor();
  }
  const csrf = await page.request.post(`${origin}/api/lead-pilot/session`, {
    headers: { Origin: "https://foreign.example.invalid" }, form: { role: "management", action: "logout" }, maxRedirects: 0,
  });
  assert.equal(csrf.status(), 403);
  const response = await signIn(page, "manager@example.invalid");
  assert.match(await response.headerValue("set-cookie"), /HttpOnly.*SameSite=Strict|SameSite=Strict.*HttpOnly/i);
  await page.getByRole("heading", { name: "Lead Register" }).waitFor();
  assert.deepEqual(await page.locator("tbody th").allTextContents(), ["MCRM 0001", "MCRM 0002"]);
  assert.equal(await page.getByRole("cell", { name: "Unassigned", exact: true }).count(), 2);
  assert.equal(await page.getByRole("cell", { name: "Unset", exact: true }).count(), 2);
  assert.equal(await page.getByRole("cell", { name: "Not recorded", exact: true }).count(), 2);
  assert.equal(await page.locator('main a[href^="/client-profile"]').count(), 0);
  await page.getByRole("link", { name: "MCRM 0001" }).click();
  await page.getByRole("heading", { name: "MCRM 0001" }).waitFor();
  assert.equal(await page.getByText("Open", { exact: true }).count(), 1);
  assert.deepEqual(await page.getByLabel("Lead Owner").locator("option").allTextContents(), ["Unassigned", "Pilot Rep A", "Pilot Rep B"]);
  await page.getByLabel("Lead Cost").fill("0");
  await submit(page, "Save cost");
  await page.getByText("Lead updated.").waitFor();
  assert.equal(await page.getByLabel("Lead Cost").inputValue(), "0");
  await page.getByLabel("Lead Cost").fill("");
  await submit(page, "Save cost");
  assert.equal(await page.getByLabel("Lead Cost").inputValue(), "");
  await navigate(page, `/lead-management?leadId=${first}&run=${run}`, true);
  await page.getByLabel("Lead Owner").selectOption(repA);
  const assignment = await submit(page, "Save owner");
  assert.equal(await assignment.headerValue("x-yello-pilot-revision"), "4");
  assert.equal(await page.getByLabel("Lead Owner").inputValue(), repA);
  await navigate(page, `/lead-management?leadId=${second}&run=${run}`, true);
  await page.getByLabel("Lead Owner").selectOption(repB);
  await submit(page, "Save owner");
  await submit(page, "Sign out");
  await page.getByRole("heading", { name: "Sign in" }).waitFor();
  assert.equal((await context.cookies()).some((cookie) => cookie.name === "yello_lead_pilot"), false);
  await navigate(page, `/rep-leads?leadId=${first}&run=${run}`, true);
  await signIn(page, "rep@example.invalid");
  await page.getByRole("heading", { name: "MCRM 0001" }).waitFor();
  assert.equal(await page.getByLabel("Lead Owner").count(), 0);
  assert.equal(await page.getByLabel("Lead Cost").count(), 0);
  assert.deepEqual(await page.getByLabel("Lead Status").locator("option").allTextContents(), ["Unset", "New Lead", "Working On It", "Nurture"]);
  const edit = (values, suppliedOrigin = origin) => page.request.post(`${origin}/api/lead-pilot/edit`, {
    headers: { Origin: suppliedOrigin }, form: { role: "rep", item: first, revision: "4", run, ...values }, maxRedirects: 0,
  });
  assert.equal((await edit({ field: "status", value: "Nurture" }, "https://foreign.example.invalid")).status(), 403);
  assert.match((await edit({ field: "cost", value: "9" })).headers().location, /notice=forbidden/);
  assert.match((await edit({ field: "owner", value: repB })).headers().location, /notice=forbidden/);
  assert.match((await edit({ item: second, revision: "2", field: "status", value: "Nurture" })).headers().location, /notice=forbidden/);
  assert.match((await edit({ field: "status", value: "Qualified" })).headers().location, /notice=invalid/);
  await page.getByLabel("Lead Status").selectOption("Nurture");
  const saved = await submit(page, "Save status");
  assert.equal(await saved.headerValue("x-yello-pilot-revision"), "5");
  assert.match((await edit({ field: "status", value: "Working On It" })).headers().location, /notice=stale/);
  await page.getByRole("link", { name: /Back to Lead Register/ }).click();
  assert.deepEqual(await page.locator("tbody th").allTextContents(), ["MCRM 0001"]);
  assert.equal(await page.locator('main a[href^="/client-profile"]').count(), 0);
  await page.getByRole("link", { name: "MCRM 0001" }).click();
  await page.reload();
  assert.equal(await page.getByLabel("Lead Status").inputValue(), "Nurture");
  const html = await page.content();
  for (const value of ["restricted-cost-canary", "private-document-canary", "private-refresh-canary", "mock.rep.session", "MCRM 0002"]) assert.ok(!html.includes(value));
  await navigate(page, `/rep-leads?leadId=${second}`, true);
  await page.getByText("Lead unavailable.").waitFor();
  assert.equal(await page.getByRole("heading", { name: /MCRM/ }).count(), 0);
  await navigate(page, `/rep-leads?leadId=LOCAL-MISSING&view=book`, true);
  await page.getByText("Lead unavailable.").waitFor();
  await navigate(page, "/rep-leads?view=calendar", true);
  await page.getByRole("heading", { name: "Lead Register" }).waitFor();
  assert.equal(await page.getByRole("button", { name: "Calendar" }).count(), 0);
  await navigate(page, "/lead-management", true);
  await page.getByText("Pilot access is unavailable").waitFor();
  assert.equal(await page.getByRole("heading", { name: "Lead Register" }).count(), 0);
  await context.addCookies([{ name: "yello_lead_pilot", value: "mock.expired.session", url: origin, httpOnly: true }]);
  await navigate(page, `/rep-leads?leadId=${first}`, true);
  await page.getByText("Your session has ended.", { exact: false }).waitFor();
  await submit(page, "Sign out");
  const revoked = await signIn(page, "revoked@example.invalid");
  assert.equal(await revoked.headerValue("set-cookie"), null);
  await page.getByText("Pilot access is unavailable", { exact: false }).waitFor();
  await signIn(page, "manager@example.invalid");
  await navigate(page, `/lead-management?leadId=${first}`, true);
  assert.equal(await page.getByLabel("Lead Status").inputValue(), "Nurture");
  await page.getByLabel("Lead Owner").selectOption("");
  await submit(page, "Save owner");
  await submit(page, "Sign out");
  await navigate(page, "/rep-leads", true);
  await signIn(page, "rep@example.invalid");
  await page.getByText("No leads available.").waitFor();
  assert.deepEqual(events, [], "hosted lead navigation must avoid browser storage for every session");

  await navigate(page, "/lead-creation?mode=rep");
  assert.equal(await page.getByRole("button", { name: /Create Lead/ }).count(), 0);
  await page.getByText("Lead creation is unavailable", { exact: false }).waitFor();
  await navigate(page, "/client-profile");
  assert.equal(await page.getByRole("link", { name: /Calendar View/ }).count(), 0);
  assert.equal(await page.getByRole("link", { name: /Create New Lead/ }).count(), 0);
  await navigate(page, "/rep-dashboard");
  assert.equal(await page.locator('a[href="/rep-leads"]').getByText("Calendar", { exact: true }).count(), 0);
  assert.equal(await page.getByRole("link", { name: /Open my leads/ }).getAttribute("href"), "/rep-leads");
  await navigate(page, "/management-dashboard");
  assert.equal(await page.getByRole("link", { name: /Open all leads/ }).getAttribute("href"), "/lead-management");
  assert.equal(await page.getByRole("link", { name: /Open Rep View/ }).count(), 0);

  const calls = readFileSync(process.env.MOCK_REST_LOG, "utf8").trim().split("\n").map(JSON.parse);
  assert.ok(calls.every((call) => call.cache === "no-store" && call.via === "POST"));
  assert.ok(calls.some((call) => call.path.endsWith("_rep_choices") && call.role === "management"));
  assert.ok(!calls.some((call) => /_(rep_choices|management_leads|set_cost|set_owner)$/.test(call.path) && call.role === "rep"));
  await context.close();
}

async function prototype(browser) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await navigate(page, "/lead-management");
  await page.getByRole("heading", { name: "Make the Next Move Count." }).waitFor();
  assert.ok(await page.locator('a[href^="/client-profile?"]').count());
  await navigate(page, "/rep-leads?leadId=PL-001000");
  await page.getByRole("heading", { name: "Ava Morgan", exact: true }).first().waitFor();
  assert.ok(await page.locator('a[href*="from=rep-leads"]').count());
  await navigate(page, "/client-profile");
  const calendar = page.getByRole("link", { name: /Calendar View/ });
  assert.equal(await calendar.getAttribute("href"), "/rep-leads?view=calendar");
  await calendar.click();
  await page.getByText("Return to the lead register.").waitFor();
  await navigate(page, "/lead-creation?mode=rep");
  await page.getByText("This lead will be allocated to Jack automatically.").waitFor();
  await page.getByLabel("Lead Type").selectOption("New Site");
  await page.getByLabel("Site Type").selectOption("Residential");
  await page.getByLabel("System Type").selectOption("PV System");
  await page.getByLabel("Appointment Type").selectOption("Not Given");
  await page.getByLabel("Lead Notes").fill("Synthetic lead creation smoke test");
  await page.getByPlaceholder("Start typing the client name").fill("Sample Browser");
  await page.getByPlaceholder("Primary phone number").fill("0400 000 001");
  await page.getByRole("button", { name: /Create Lead/ }).click();
  await page.getByText("This lead now appears in My Lead Management on this device.", { exact: false }).waitFor();
  const created = page.getByRole("link", { name: /Open the lead/ });
  assert.match(await created.getAttribute("href"), /^\/rep-leads\?leadId=LOCAL-/);
  await created.click();
  await page.getByRole("heading", { name: "Sample Browser", exact: true }).first().waitFor();
  await navigate(page, "/rep-dashboard");
  assert.equal(await page.getByRole("link", { name: "Calendar", exact: true }).last().getAttribute("href"), "/rep-leads");
  await navigate(page, "/management-dashboard");
  assert.equal(await page.getByRole("link", { name: "Open Rep View" }).getAttribute("href"), "/rep-leads");
  await context.close();
}

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_BIN ?? "/usr/bin/chromium", args: ["--no-sandbox"] });
  try {
    await (process.argv[2] === "hosted" ? hosted : prototype)(browser);
    console.log(`Lead pilot browser checks passed (${process.argv[2]}).`);
  } finally {
    await browser.close();
  }
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
