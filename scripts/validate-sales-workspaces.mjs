import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import {
  actors,
  asUser,
  openDatabase,
  setupDatabase,
} from "./qa/sales-database.mjs";
import { serveProvider } from "./qa/sales-provider.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const require = createRequire(import.meta.url);
const playwright = require(
  require.resolve("playwright-core", {
    paths: [
      process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES || root,
      process.env.YELLO_QA_TOOLS || root,
    ],
  }),
);
const dir = await mkdtemp(join(tmpdir(), "yello-records-"));
let db = openDatabase(dir),
  server,
  browser,
  child;
const ids = {
  a: "22222222-0000-4000-8000-000000000001",
  b: "22222222-0000-4000-8000-000000000002",
  template: "22222222-0000-4000-8000-000000000003",
};
const q1 = "11111111-0000-4000-8000-000000000001",
  q2 = "11111111-0000-4000-8000-000000000002";
try {
  await setupDatabase(db);
  await db.query(
    "update yello_rep_private.sales_documents set training_resource=true where document_id=$1",
    [ids.template],
  );
  await assert.rejects(
    () =>
      db.query(
        "update yello_rep_private.sales_documents set training_resource=true where document_id=$1",
        [ids.a],
      ),
    { code: "23514" },
  );
  await db.query(
    "update yello_rep_private.completed_sales set published_commission_cents=12500 where sale_id='QA-SALE-B'",
  );
  const provider = await serveProvider(() => db);
  server = provider.server;
  const socket = createServer().listen(0, "127.0.0.1");
  await once(socket, "listening");
  const origin = "http://127.0.0.1:" + socket.address().port;
  await new Promise((resolve) => socket.close(resolve));
  child = spawn(
    process.execPath,
    [
      "--import",
      new URL("./qa/local-fetch.mjs", import.meta.url).href,
      join(root, "node_modules/next/dist/bin/next"),
      "start",
      "rep-app",
      "--hostname",
      "127.0.0.1",
      "--port",
      new URL(origin).port,
    ],
    {
      cwd: root,
      stdio: ["ignore", "pipe", "pipe"],
      env: {
        ...process.env,
        YELLO_APP_ORIGIN: origin,
        YELLO_QA_PROVIDER: provider.origin,
        SUPABASE_PUBLISHABLE_KEY: "sb_publishable_sales_qa",
        NEXT_TELEMETRY_DISABLED: "1",
      },
    },
  );
  let log = "";
  child.stdout.on("data", (c) => (log += c));
  child.stderr.on("data", (c) => (log += c));
  for (let i = 0; i < 120; i++) {
    if (
      await fetch(origin).then(
        (r) => r.ok,
        () => false,
      )
    )
      break;
    assert.ok(i < 119 && child.exitCode === null, log);
    await delay(100);
  }
  browser = await playwright.chromium.launch({
    headless: true,
    executablePath: process.env.YELLO_TEST_CHROMIUM,
  });
  const page = await browser.newPage(),
    api = page.context().request;
  page.setDefaultTimeout(10000);
  async function login(user) {
    await page.goto(origin);
    await page.getByLabel("Email").fill(user + "@example.invalid");
    await page.getByLabel("Password").fill("synthetic local test");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await page.getByRole("button", { name: "Sign out" }).waitFor();
  }
  async function logout() {
    await page.getByRole("button", { name: "Sign out" }).click();
    await page
      .getByRole("heading", { name: "Sign in to Yello Sales" })
      .waitFor();
  }
  const nav = (label) =>
    page
      .getByRole("navigation", { name: "Sales" })
      .getByRole("link", { name: label, exact: true })
      .click();
  const download = (id) => api.get(origin + "/documents/" + id + "/download");
  async function verifyFile(id, expected) {
    const reply = await download(id);
    if (expected === null) {
      assert.equal(reply.status(), 404);
      assert.equal((await reply.body()).length, 0);
    } else {
      assert.equal(reply.status(), 200);
      assert.equal(await reply.text(), expected);
      assert.match(reply.headers()["content-disposition"], /^attachment/);
      assert.match(reply.headers()["cache-control"], /no-store/);
    }
  }
  const template = "Site checklist: __________________";
  const contract = (user) =>
    "Synthetic test contract for Client " + user.toUpperCase() + ".";
  await verifyFile(ids.template, null);
  for (const user of ["a", "b", "director"]) {
    await login(user);
    await nav("Documents");
    await page
      .getByRole("link", { name: "Download Blank site checklist" })
      .waitFor();
    await verifyFile(ids.template, template);
    const director = user === "director";
    for (const rep of ["a", "b"]) {
      const allowed = director || user === rep;
      assert.equal(
        await page
          .getByRole("link", {
            name: "Download Test contract " + rep.toUpperCase(),
          })
          .count(),
        Number(allowed),
      );
      await verifyFile(ids[rep], allowed ? contract(rep) : null);
    }
    await page
      .getByRole("link", { name: "Shared templates", exact: true })
      .click();
    assert.equal(
      await page.getByText("Test contract A", { exact: true }).count(),
      0,
    );
    await page.getByRole("link", { name: "Client files", exact: true }).click();
    assert.equal(
      await page.getByText("Blank site checklist", { exact: true }).count(),
      0,
    );
    await nav("Completed sales");
    for (const rep of ["a", "b"]) {
      assert.equal(
        await page
          .getByRole("link", { name: "Test Client " + rep.toUpperCase() })
          .count(),
        Number(director || rep === user),
      );
      const status = await api.get(
        origin + "/completed-sales?id=QA-SALE-" + rep.toUpperCase(),
      );
      assert.equal(status.status(), director || rep === user ? 200 : 404);
    }
    await page
      .getByRole("link", {
        name: "Test Client " + (director ? "A" : user.toUpperCase()),
        exact: true,
      })
      .click();
    await page.getByRole("link", { name: "View client files" }).click();
    assert.equal(
      await page.getByRole("link", { name: /Download Test contract/ }).count(),
      1,
    );
    if (user === "b") {
      await page.setViewportSize({ width: 390, height: 844 });
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      await page.setViewportSize({ width: 1280, height: 800 });
    }
    await logout();
  }
  console.log(
    "PASS: both reps, Director, direct sale and file links, template bytes, filters and narrow viewport",
  );
  await login("manager");
  assert.equal((await api.get(origin + "/documents")).status(), 404);
  assert.equal((await api.get(origin + "/completed-sales")).status(), 404);
  await verifyFile(ids.a, null);
  await logout();

  await login("a");
  await nav("Access requests");
  await page.getByLabel("Sales board or section").fill("Deal Board");
  await page.getByLabel("Business reason").fill("Review an assigned deal");
  await page.getByRole("button", { name: "Send to management" }).click();
  await page.getByText("Awaiting Management", { exact: true }).waitFor();
  const accessLink = page.url();
  await logout();
  await login("b");
  assert.equal((await api.get(accessLink)).status(), 404);
  await logout();
  await login("director");
  await page.goto(accessLink);
  await page.getByRole("button", { name: "Confirm business need" }).click();
  await page.getByText("Awaiting Administrator", { exact: true }).waitFor();
  await logout();
  const priceNotice =
    "Test quotes only. Use the existing manual approval process for customer discounts.";
  for (const [id, button, status] of [
    [q1, "Approve requested price", "Approved"],
    [q2, "Return to rep", "Returned to Rep"],
  ]) {
    const url = origin + "/price-approvals?id=" + id;
    await login("a");
    await page.goto(url);
    await page.getByText(priceNotice, { exact: true }).waitFor();
    await page.getByLabel("Customer requested price (AUD)").fill("13200.25");
    await page
      .getByLabel("Supporting evidence or reference")
      .fill("Synthetic evidence");
    await page.getByRole("button", { name: "Submit price request" }).click();
    await page
      .getByText("Pending Management Review", { exact: true })
      .waitFor();
    await logout();
    await login("b");
    assert.equal((await api.get(url)).status(), 404);
    await logout();
    await login("director");
    await page.goto(url);
    await nav("Price approvals");
    await page.getByText(priceNotice, { exact: true }).waitFor();
    await page.goto(url);
    await page.getByText(priceNotice, { exact: true }).waitFor();
    await page.getByText(/Below protected floor/).waitFor();
    await page
      .getByLabel("Management decision note")
      .fill("Private test decision");
    await page.getByRole("button", { name: button, exact: true }).click();
    await page.getByText(status, { exact: true }).waitFor();
    await logout();
    await login("a");
    await page.goto(url);
    await page.getByText(status, { exact: true }).waitFor();
    assert.doesNotMatch(
      await page.content(),
      /Private test decision|Below protected floor/,
    );
    await logout();
  }
  console.log(
    "PASS: access request confirmation, both price decisions and private Director notes",
  );
  await login("director");
  await nav("Rep View · My Leads");
  await nav("Management View · Lead Management");
  await page
    .getByRole("link", { name: "Allocate lead for Test Allocation Prospect" })
    .click();
  await page
    .getByRole("combobox", { name: /^Assign to/ })
    .selectOption({ label: "Test Sales Rep A" });
  await page.getByLabel("Handover note").fill("Verify the handover");
  await page.getByRole("button", { name: "Assign lead", exact: true }).click();
  await page.getByText("Lead assigned to the selected rep.").waitFor();
  await logout();

  await db.close();
  db = openDatabase(dir);
  await login("a");
  await page.goto(accessLink);
  await page.getByText("Awaiting Administrator", { exact: true }).waitFor();
  await page.goto(origin + "/price-approvals?id=" + q1);
  await page.getByText("Approved", { exact: true }).waitFor();
  await verifyFile(ids.a, contract("a"));
  await nav("My Leads");
  await page
    .getByRole("link", { name: "View lead for Test Allocation Prospect" })
    .waitFor();
  const pipelineLead = "PL-TEST-ALLOC-001";
  const dealLink = origin + "/deals?id=" + pipelineLead;
  await page
    .getByRole("link", { name: "View lead for Test Allocation Prospect" })
    .click();
  await page.getByLabel("Lead status").selectOption("Qualified");
  await page.getByLabel("Next action").fill("Confirm project assessment");
  await page.getByRole("button", { name: "Save lead", exact: true }).click();
  await page.getByRole("heading", { name: "New Deal", exact: true }).waitFor();
  await page.getByLabel("Deal stage").selectOption("Project Assessment");
  await page.getByLabel("Next action").fill("Confirm roof details");
  await page.getByRole("button", { name: "Save deal", exact: true }).click();
  await page.getByRole("heading", { name: "Project Assessment" }).waitFor();
  await page.getByLabel("Contact method").selectOption("Call");
  await page
    .getByLabel("Conversation note")
    .fill("Client confirmed site access");
  await page.getByRole("button", { name: "Log communication" }).click();
  await page
    .getByText("Client confirmed site access", { exact: true })
    .waitFor();
  await nav("Communications");
  await page
    .getByText("Client confirmed site access", { exact: true })
    .waitFor();
  await nav("Dashboard");
  await page.getByRole("heading", { name: "Open deals" }).waitFor();
  assert.equal(
    await page
      .getByRole("heading", { name: "Open deals" })
      .locator("..")
      .locator("strong")
      .innerText(),
    "1",
  );
  await nav("Commissions");
  await page.getByText("Awaiting published amount", { exact: true }).waitFor();
  assert.equal(
    await page.getByText("Test Client B", { exact: true }).count(),
    0,
  );
  await nav("Pricelist");
  await page.getByRole("link", { name: "Test Allocation Prospect" }).click();
  assert.match(await page.locator("main").innerText(), /Site type/);
  for (const [name, value] of [
    ["Site type", "Residential"],
    ["System type", "PV"],
    ["Building type", "Torrens Title"],
    ["Phase", "Single Phase"],
    ["Roof type", "Metal"],
    ["Height", "Single"],
  ]) {
    await page.getByLabel(name, { exact: true }).selectOption(value);
  }
  await page.getByLabel("Site checks complete").check();
  await page.getByRole("button", { name: "Show packages" }).click();
  await page.getByRole("columnheader", { name: "Approved price" }).waitFor();
  assert.ok((await page.locator("tbody tr").count()) > 0);
  await nav("Calculators");
  await page
    .getByRole("navigation", { name: "Calculator selection" })
    .waitFor();
  await page.getByRole("button", { name: "Calculate STCs" }).click();
  await page.getByRole("link", { name: "PRC calculator", exact: true }).click();
  await page
    .getByRole("link", { name: "Vendor calculators", exact: true })
    .click();
  await page.getByText("per month", { exact: false }).first().waitFor();
  await nav("Training");
  await page.getByRole("heading", { name: "From lead to deal" }).waitFor();
  await page
    .getByRole("link", { name: "Blank site checklist", exact: true })
    .waitFor();
  await logout();
  await login("b");
  await nav("Commissions");
  await page.getByText("$125.00", { exact: true }).waitFor();
  await nav("Training");
  await page
    .getByRole("link", { name: "Blank site checklist", exact: true })
    .waitFor();
  assert.equal((await api.get(dealLink)).status(), 404);
  assert.equal(
    (await api.get(origin + "/pricelist?id=" + pipelineLead)).status(),
    404,
  );
  await nav("Communications");
  assert.equal(await page.getByText("Client confirmed site access").count(), 0);
  await logout();
  await login("director");
  await page.goto(dealLink);
  await page.getByText("Client confirmed site access").waitFor();
  assert.equal(
    await page.getByRole("button", { name: "Save deal" }).count(),
    0,
  );
  await logout();
  await db.close();
  db = openDatabase(dir);
  await login("a");
  await page.goto(dealLink);
  await page.getByText("Client confirmed site access").waitFor();
  assert.equal(
    (
      await db.query(
        "select count(*)::int as n from yello_rep_private.sales_deals where lead_id=$1",
        [pipelineLead],
      )
    ).rows[0].n,
    1,
  );
  await db.query(
    "update public.yello_rep_leads set assigned_rep_id=$1 where lead_id=$2",
    [actors.b, pipelineLead],
  );
  assert.equal((await api.get(dealLink)).status(), 404);
  await logout();
  await login("b");
  await page.goto(dealLink);
  await page.getByRole("button", { name: "Save deal", exact: true }).waitFor();
  await page
    .getByText("Client confirmed site access", { exact: true })
    .waitFor();
  await logout();
  await login("a");
  console.log(
    "PASS: qualify lead, edit deal, log communication, shared pricing and calculators, dashboard, commissions, cross-rep isolation and persistence",
  );
  await db.query(
    "update public.yello_rep_leads set assigned_rep_id=$1 where lead_id='PL-TEST-001'",
    [actors.b],
  );
  await verifyFile(ids.a, null);
  await nav("Completed sales");
  await page.getByRole("link", { name: "Test Client A", exact: true }).click();
  assert.equal(
    await page.getByRole("link", { name: "View client files" }).count(),
    0,
  );
  await logout();
  await login("b");
  await verifyFile(ids.a, contract("a"));
  assert.equal(
    (await api.get(origin + "/completed-sales?id=QA-SALE-A")).status(),
    404,
  );
  await logout();
  console.log(
    "PASS: Director allocation, persistence, reassignment revokes a copied file link while preserving sales attribution",
  );

  const sessionId = randomUUID(),
    claims = {
      sub: actors.b,
      session_id: sessionId,
      exp: Math.floor(Date.now() / 1000) + 1800,
    };
  await db.query("insert into auth.sessions values ($1,$2,null)", [
    sessionId,
    actors.b,
  ]);
  const run = (sql, args = []) =>
    asUser(db, claims, (tx) => tx.query(sql, args));
  await assert.rejects(
    () => run("select content from yello_rep_private.sales_documents"),
    { code: "42501" },
  );
  await assert.rejects(
    () =>
      run("select public.yello_decide_price_request($1,'Approved','test')", [
        q1,
      ]),
    { code: "42501" },
  );
  const saveWork = async (id, lead, action, kind, detail, expected) =>
    (
      await run(
        "select public.yello_save_sales_work($1,$2,$3,$4,$5,$6,'') as result",
        [id, lead, action, kind, detail, expected],
      )
    ).rows[0].result;
  const event = randomUUID();
  const revision = String(
    (
      await db.query(
        "select revision from yello_rep_private.sales_deals where lead_id=$1",
        [pipelineLead],
      )
    ).rows[0].revision,
  );
  const update = [
    event,
    pipelineLead,
    "deal",
    "Follow Up",
    "Book next call",
    revision,
  ];
  assert.equal(await saveWork(...update), "saved");
  assert.equal(await saveWork(...update), "saved");
  assert.equal(
    (
      await db.query(
        "select count(*)::int as n from yello_rep_private.sales_activity where event_id=$1",
        [event],
      )
    ).rows[0].n,
    1,
  );
  assert.equal(
    await saveWork(
      randomUUID(),
      pipelineLead,
      "deal",
      "Negotiation",
      "Stale edit",
      revision,
    ),
    "stale",
  );
  assert.equal(
    await saveWork(
      randomUUID(),
      "PL-TEST-002",
      "deal",
      "New Deal",
      "Reopen completed sale",
      "0",
    ),
    "stale",
  );
  await db.query(
    "update public.yello_rep_leads set assigned_rep_id=$1 where lead_id=$2",
    [actors.a, pipelineLead],
  );
  await assert.rejects(
    () =>
      saveWork(
        randomUUID(),
        pipelineLead,
        "contact",
        "Call",
        "Foreign write",
        "",
      ),
    { code: "42501" },
  );
  await db.query("delete from auth.sessions where id=$1", [sessionId]);
  assert.equal(
    (
      await run("select * from public.yello_sales_document_content($1)", [
        ids.template,
      ])
    ).rows.length,
    0,
  );
  console.log(
    "PASS: direct database permissions and revoked-session file denial",
  );
} finally {
  if (browser) await browser.close();
  if (child && child.exitCode === null) {
    const exit = once(child, "exit");
    child.kill();
    await exit;
  }
  if (server) await new Promise((resolve) => server.close(resolve));
  await db.close();
  await rm(dir, { force: true, recursive: true });
}
