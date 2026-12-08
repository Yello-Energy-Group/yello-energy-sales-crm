import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { access, mkdir, mkdtemp, readFile, rm, writeFile, unlink } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { setTimeout as pause } from "node:timers/promises";

const [mode, sourceArg, commitArg, pinnedScratch] = process.argv.slice(2);
const isPinnedWorker = mode === "--pinned-worker";
const workspace = isPinnedWorker ? fileURLToPath(new URL("../", import.meta.url)) : process.cwd();
const pinnedSource = isPinnedWorker ? sourceArg : workspace;
const pinnedCommit = isPinnedWorker ? commitArg : sourceArg;
const environmentNames = new Set(["PATH", "SYSTEMROOT", "WINDIR", "COMSPEC", "PATHEXT", "TEMP", "TMP", "TMPDIR",
  "SYSTEMDRIVE", "USERPROFILE", "HOMEDRIVE", "HOMEPATH", "HOME", "LOCALAPPDATA", "APPDATA", "NUMBER_OF_PROCESSORS",
  "QA_PLAYWRIGHT", "QA_EDGE", "QA_OPENSSL", "QA_PGLITE", "NEXT_TELEMETRY_DISABLED", "FORCE_COLOR", "GIT_CONFIG_COUNT", "GIT_CONFIG_KEY_0", "GIT_CONFIG_VALUE_0"]);
for (const name of Object.keys(process.env)) {
  assert.ok(environmentNames.has(name.toUpperCase()), `Run with the synthetic environment allowlist. Unexpected variable: ${name}`);
}
for (const name of ["QA_PLAYWRIGHT", "QA_EDGE", "QA_OPENSSL", "QA_PGLITE"]) assert.ok(process.env[name], `Missing ${name}`);
const environment = { ...process.env, NEXT_TELEMETRY_DISABLED: "1", FORCE_COLOR: "0" };
const base = "12984d9b8364114da7708a83eb103ad090f30add";
const next = "node_modules/next/dist/bin/next";
const wrapper = "scripts/full-prototype.mjs";
const routeList = (text) => text.split(/\s+/).filter(Boolean).sort();
const fullRoutes = routeList(`
  / /_global-error /_not-found /access-control /api/deal-quote /api/pricelist /api/pricing-options /approvals
  /audit-reports /client-activity /client-profile /commissions /contractors /deals /deals/report-gallery /deals/report-preview
  /extras-addons /finance-calculator /formatting-standard /gp-protection /inventory /lead-creation /lead-management
  /management-dashboard /my-access /palette-review /prc-calculator /price-match /proposal-templates
  /proposal-templates/default-proposal /quick-price /reactivation /rep-commissions /rep-dashboard /rep-database /rep-leads
  /rep-notes /rep-notifications /rep-tools /sales-submission /stc-calculator /theme /theme-two
`);
const sourceInputs = /^(?:app\/|components\/|data\/|lib\/|public\/|rep-app\/|docs\/BUSINESS_RULES\.md$|scripts\/|supabase\/(?:fixtures|migrations|tests)\/|types\/|AGENTS\.md$|next-env\.d\.ts$|next\.config\.ts$|proxy\.ts$|package\.json$|pnpm-lock\.yaml$|tsconfig(?:\.full-(?:local|hosted))?\.json$)/;
const declarationInputs = ["AGENTS.md", "next-env.d.ts", "tsconfig.json", "tsconfig.full-local.json", "tsconfig.full-hosted.json"];
function gitResult(cwd, args, { encoding, input, gitEnvironment = environment } = {}) {
  const env = {
    ...gitEnvironment,
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_CONFIG_GLOBAL: process.platform === "win32" ? "NUL" : "/dev/null",
  };
  const result = spawnSync("git", ["--no-replace-objects", "-c", `safe.directory=${resolve(cwd).replaceAll("\\", "/")}`, ...args], {
    cwd, env, encoding, input, maxBuffer: 64 * 1024 * 1024, windowsHide: true,
  });
  assert.equal(result.status, 0, result.stderr?.toString() || result.error?.message);
  return result.stdout;
}
const gitAt = (cwd, ...args) => gitResult(cwd, args, { encoding: "utf8" });
const git = (...args) => gitAt(isPinnedWorker ? pinnedSource : workspace, ...args);

async function stageSources(source, commit, stage) {
  const entries = [];
  const destinations = new Set();
  for (const entry of gitAt(source, "ls-tree", "-r", "-z", "--full-tree", commit).split("\0").filter(Boolean)) {
    const separator = entry.indexOf("\t");
    const [mode, type, blob] = entry.slice(0, separator).split(" ");
    const file = entry.slice(separator + 1);
    if (!sourceInputs.test(file) || /(?:^|\/)\.env/.test(file)) continue;
    assert.match(mode, /^100(?:644|755)$/, `Nonregular input in commit ${commit}: ${file}`);
    assert.equal(type, "blob");
    assert.match(blob, /^[a-f0-9]{40,64}$/);
    assert.ok(file.split("/").every((part) => part && !/[. ]$/.test(part) && !/[\\:<>"|?*\x00-\x1f]/.test(part)), `Invalid staged file: ${file}`);
    const destination = process.platform === "win32" ? file.toLowerCase() : file;
    assert.ok(!destinations.has(destination), `Duplicate staged file: ${file}`);
    destinations.add(destination);
    entries.push({ blob, file });
  }
  const blobs = gitResult(source, ["cat-file", "--batch"], {
    input: entries.map(({ blob }) => blob + "\n").join(""),
  });
  let offset = 0;
  for (const { blob, file } of entries) {
    const headerEnd = blobs.indexOf(10, offset);
    assert.ok(headerEnd >= offset);
    const [id, type, size] = blobs.toString("ascii", offset, headerEnd).split(" ");
    assert.equal(id, blob);
    assert.equal(type, "blob");
    assert.match(size, /^\d+$/);
    const contentEnd = headerEnd + 1 + Number(size);
    assert.equal(blobs[contentEnd], 10);
    const target = join(stage, file);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, blobs.subarray(headerEnd + 1, contentEnd), { flag: "wx" });
    offset = contentEnd + 1;
  }
  assert.equal(offset, blobs.length);
}

async function stageWorkspace(commit, stage) {
  await stageSources(isPinnedWorker ? pinnedSource : workspace, commit, stage);
  const { copyStagedDependencies } = await import(pathToFileURL(join(stage, "scripts/staged-dependencies.mjs")).href);
  await copyStagedDependencies(isPinnedWorker ? pinnedSource : workspace, stage);
}

async function checkSourceStaging(scratch) {
  const source = join(scratch, "input-fixture");
  const stage = join(scratch, "input-stage");
  await mkdir(join(source, "app"), { recursive: true });
  await mkdir(join(source, "data"));
  await mkdir(join(source, "scripts", "fixtures"), { recursive: true });
  await mkdir(join(source, "supabase", "migrations"), { recursive: true });
  const verifier = "scripts/fixtures/approved-verification.mjs";
  const migration = "supabase/migrations/approved.sql";
  await mkdir(stage);
  const approved = ["app/approved.ts", "data/approved.json"];
  const stagedOnly = ["app/draft.ts", "data/staged-only.json"];
  const untracked = ["app/untracked.ts", "data/untracked.json"];
  for (const name of [...approved, ...stagedOnly, ...untracked]) await writeFile(join(source, name), "synthetic committed bytes");
  await writeFile(join(source, verifier), "export const verdict = 'committed verifier';");
  await writeFile(join(source, migration), "select 'committed migration';");
  const hooks = join(scratch, "empty-fixture-hooks");
  await mkdir(hooks);
  const syntheticGlobal = join(scratch, "synthetic-global.gitconfig");
  await writeFile(syntheticGlobal, "[commit]\n\tgpgsign = true\n");
  const gitEnvironment = { ...environment, GIT_CONFIG_GLOBAL: syntheticGlobal };
  const fixtureGitResult = (args, input) => gitResult(source, args, { encoding: "utf8", input, gitEnvironment });
  const fixtureGit = (...args) => fixtureGitResult(args);
  const commitFixture = (message) => fixtureGit("-c", "user.name=Sales QA", "-c", "user.email=qa@example.test",
    "commit", "--quiet", "-m", message);
  fixtureGit("init", "--quiet", "--template=");
  assert.equal(fixtureGit("config", "--global", "--list"), "");
  fixtureGit("config", "--local", "core.hooksPath", hooks);
  fixtureGit("config", "--local", "commit.gpgsign", "false");
  fixtureGit("add", "--", ...approved, verifier, migration);
  commitFixture("Approved fixture");
  const approvedCommit = fixtureGit("rev-parse", "HEAD").trim();

  fixtureGit("add", "--", ...stagedOnly);
  await writeFile(join(source, approved[0]), "synthetic outside the approved version");
  fixtureGit("add", "--", approved[0]);
  await writeFile(join(source, approved[1]), "synthetic unstaged dirty bytes");
  await writeFile(join(source, verifier), "throw Error('dirty verification must never run');");
  await writeFile(join(source, migration), "select 'dirty migration';");
  await stageSources(source, approvedCommit, stage);
  assert.equal((await import(pathToFileURL(join(stage, verifier)).href)).verdict, "committed verifier");
  assert.equal(await readFile(join(stage, migration), "utf8"), "select 'committed migration';");
  for (const name of approved) assert.equal(await readFile(join(stage, name), "utf8"), "synthetic committed bytes");
  for (const name of [...stagedOnly, ...untracked]) await assert.rejects(access(join(stage, name)), { code: "ENOENT" });

  fixtureGit("reset", "--quiet", approvedCommit);
  const linkBlob = fixtureGitResult(["hash-object", "-w", "--stdin"], "../synthetic-link-target").trim();
  fixtureGit("update-index", "--add", "--cacheinfo", `120000,${linkBlob},data/synthetic-link`);
  commitFixture("Nonregular fixture");
  const badCommit = fixtureGit("rev-parse", "HEAD").trim();
  const rejectionStage = join(scratch, "input-rejection");
  await mkdir(rejectionStage);
  await assert.rejects(stageSources(source, badCommit, rejectionStage), /Nonregular input in commit/);
  await assert.rejects(access(join(rejectionStage, approved[0])), { code: "ENOENT" });
  fixtureGit("replace", approvedCommit, badCommit);
  const originalStage = join(scratch, "unreplaced-input-stage");
  await mkdir(originalStage);
  await stageSources(source, approvedCommit, originalStage);
  assert.deepEqual(await readFile(join(originalStage, approved[0])), await readFile(join(stage, approved[0])));
  assert.deepEqual(await readFile(join(originalStage, verifier)), await readFile(join(stage, verifier)));
  await assert.rejects(access(join(originalStage, "data/synthetic-link")), { code: "ENOENT" });
  console.log("Pinned staging used original committed source and test bytes, ignored the replacement and Git settings, and excluded unapproved files.");
}

const snapshot = (cwd) => Promise.all(declarationInputs.map((file) => readFile(join(cwd, file))));
const checkRoutes = async (cwd, output) => {
  const manifest = JSON.parse(await readFile(join(cwd, output, "app-path-routes-manifest.json"), "utf8"));
  assert.deepEqual(Object.values(manifest).sort(), fullRoutes);
};

function run(cwd, args, options = {}) {
  const processChild = spawn(process.execPath, args, {
    cwd, env: { ...environment, ...options.env },
    stdio: ["ignore", "pipe", "pipe", ...(options.ipc ? ["ipc"] : [])], windowsHide: true,
  });
  let output = "";
  for (const stream of [processChild.stdout, processChild.stderr]) stream.on("data", (chunk) => { output += chunk; });
  const exited = once(processChild, "exit");
  return { processChild, exited, output: () => output };
}

async function checked(cwd, args, options) {
  const running = run(cwd, args, options);
  const [status] = await running.exited;
  assert.equal(status, 0, running.output());
  return running.output();
}

async function availablePort() {
  const server = createServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const port = server.address().port;
  await new Promise((accept) => server.close(accept));
  return port;
}

async function start(cwd, invocation, { env, preload, ipc, ownedTree } = {}) {
  const port = await availablePort();
  const server = run(cwd, [...(preload ? ["--import", pathToFileURL(join(cwd, preload)).href] : []), ...invocation, "--port", String(port)], { env, ipc });
  const stop = async () => {
    if (server.processChild.exitCode === null) {
      if (ipc) server.processChild.disconnect();
      else if (ownedTree && process.platform === "win32") {
        const result = spawnSync("taskkill.exe", ["/pid", String(server.processChild.pid), "/t", "/f"], { env: environment, windowsHide: true });
        assert.equal(result.status, 0, "Could not stop the owned pilot development tree.");
      } else server.processChild.kill();
    }
    await server.exited;
  };
  try {
    const deadline = Date.now() + 30000;
    while (!/Ready in|Ready on/i.test(server.output())) {
      assert.equal(server.processChild.exitCode, null, server.output());
      assert.ok(Date.now() < deadline, `Next server did not start. ${server.output()}`);
      await pause(100);
    }
    return { port, stop, log: server.output };
  } catch (error) {
    await stop();
    throw error;
  }
}

async function checkProfileBuilds(cwd, reverse = false) {
  const before = await snapshot(cwd);
  if (!reverse) {
    console.log("Starting staged local development to verify the declaration lock.");
    const development = await start(cwd, [wrapper, "local", "dev"], { ipc: true });
    try {
      const blocked = run(cwd, [wrapper, "hosted", "build"]);
      assert.equal((await blocked.exited)[0], 1);
      assert.match(blocked.output(), /already owns the declaration lock/);
      const edited = ["AGENTS.md", "tsconfig.full-local.json"];
      for (const file of edited) {
        const absolute = join(cwd, file);
        await writeFile(absolute, Buffer.concat([await readFile(absolute), Buffer.from("\n// synthetic developer edit\n")]));
      }
      const expected = await Promise.all(edited.map((file) => readFile(join(cwd, file))));
      await development.stop();
      assert.deepEqual(await Promise.all(edited.map((file) => readFile(join(cwd, file)))), expected);
      await Promise.all(edited.map((file) => writeFile(join(cwd, file), before[declarationInputs.indexOf(file)])));
      console.log("Stopping local development preserved concurrent developer edits.");
    } finally { await development.stop(); }
    assert.deepEqual(await snapshot(cwd), before, "Local development must restore tracked config/declarations.");
    console.log("Concurrent hosted writer refused and development restored tracked files.");
  }
  for (const profile of reverse ? ["hosted", "local"] : ["local", "hosted"]) {
    console.log(`Building staged ${profile} full profile.`);
    await checked(cwd, [wrapper, profile, "build"]);
    await checkRoutes(cwd, profile === "local" ? ".next" : ".next-hosted");
    assert.deepEqual(await snapshot(cwd), before, `${profile} build rewrote tracked files.`);
    console.log(`${profile} full build and exact approved route manifest passed.`);
    if (!reverse && profile === "local") {
      await assert.rejects(access(join(cwd, ".next-hosted", "BUILD_ID")), { code: "ENOENT" });
      await checkStandaloneTypes(cwd, "between full local and hosted builds");
    }
  }
}

async function checkStandaloneTypes(cwd, phase) {
  const before = await snapshot(cwd);
  await checked(cwd, [wrapper, "all", "typecheck"]);
  assert.deepEqual(await snapshot(cwd), before);
  console.log(`Full local, full hosted and staged pilot typecheck passed ${phase}.`);
}

async function checkPilotAndTypes(cwd, scratch) {
  const { copyVersionedFiles, pilotTypecheckInputs } = await import("./staged-files.mjs");
  const pilot = await start(cwd, [next, "dev", "rep-app", "--hostname", "127.0.0.1"], { ownedTree: true });
  const sentinels = ["rep-app/app/staging-sentinel.ts", "rep-app/lib/staging-sentinel.json"];
  try {
    assert.equal((await fetch(`http://127.0.0.1:${pilot.port}/`)).status, 200);
    const declarations = ["next-env.d.ts", ".next/dev/types/routes.d.ts", ".next/dev/types/root-params.d.ts"];
    const pilotSnapshot = () => Promise.all(declarations.map((file) => readFile(join(cwd, "rep-app", file))));
    const originalPilot = await pilotSnapshot();
    for (const file of sentinels) await writeFile(join(cwd, file), "deliberately invalid synthetic input", { flag: "wx" });
    const stagedPilot = join(scratch, "pilot-input-proof");
    await mkdir(stagedPilot);
    await copyVersionedFiles(cwd, stagedPilot, pilotTypecheckInputs);
    for (const file of sentinels) await assert.rejects(access(join(stagedPilot, file)), { code: "ENOENT" });
    await checkStandaloneTypes(cwd, "while the pilot development server was running");
    assert.deepEqual(await pilotSnapshot(), originalPilot);
    assert.equal((await fetch(`http://127.0.0.1:${pilot.port}/`)).status, 200);
  } finally {
    await pilot.stop();
    for (const file of sentinels) await rm(join(cwd, file), { force: true });
  }
  console.log("Active pilot development declarations stayed byte-for-byte intact; untracked pilot source/data stayed out of its typecheck.");
  await checked(cwd, [next, "build", "rep-app"]);
  console.log(await checked(cwd, ["scripts/validate-rep-signin.mjs", "--browser"], { env: {
    CODEX_PRIMARY_RUNTIME_NODE_MODULES: dirname(dirname(process.env.QA_PLAYWRIGHT)),
    YELLO_TEST_CHROMIUM: process.env.QA_EDGE,
  } }));
  for (const guard of ["validate-pricing-source.mjs", "validate-approved-battery-combo-pricing.mjs", "validate-pricing-options.mjs",
    "validate-project-requirements.mjs", "validate-rep-leads.mjs", "validate-client-profile.mjs", "validate-approvals.mjs",
    "validate-gp-protection.mjs", "validate-sidebar-navigation.mjs", "validate-client-activity.mjs", "validate-commissions.mjs",
    "validate-inventory-costs.mjs", "validate-new-workspaces.mjs", "validate-assessment-calculations.mjs", "validate-access-control.mjs",
    "validate-lead-creation.mjs", "validate-lead-management.mjs", "validate-rebate-calculations.mjs",
    "validate-racking-calculations.mjs", "validate-battery-calculations.mjs", "validate-product-system-types.mjs"]) {
    console.log((await checked(cwd, ["scripts/" + guard])).trim());
  }
}

async function checkAssetInventory(cwd) {
  const { hostedPublicAssets } = await import("./hosted-public-assets.mjs");
  const expected = git("ls-tree", "-r", "--name-only", base, "--", "public").trim().split(/\r?\n/).map((file) => file.slice(7));
  assert.deepEqual([...hostedPublicAssets].sort(), expected.sort());
  const directory = join(cwd, "public", "private-reports");
  await mkdir(directory);
  const file = join(directory, "not-approved.txt");
  await writeFile(file, "synthetic ignored sentinel");
  try {
    for (const action of ["build", "start"]) {
      const attempt = run(cwd, [wrapper, "hosted", action]);
      assert.equal((await attempt.exited)[0], 1);
      assert.match(attempt.output(), /Unapproved hosted public directory/);
    }
    assert.equal(await readFile(file, "utf8"), "synthetic ignored sentinel");
  } finally {
    await unlink(file);
    await rm(directory, { recursive: true });
  }
}

async function checkLocalRuntime(cwd) {
  const local = await start(cwd, [wrapper, "local", "start"]);
  try {
    for (const [page, content] of [["/", "Project Requirement"], ["/gp-protection", "CONTROLLED PRICING REGISTER"], ["/rep-leads", "Start the Conversation."]]) {
      const response = await fetch(`http://127.0.0.1:${local.port}${page}`);
      assert.equal(response.status, 200);
      const html = await response.text();
      assert.doesNotMatch(html, /<html\b[^>]*\bdata-review-pending\b|Sales CRM sign-in required/i);
      assert.ok(html.includes(content), `Missing route content on ${page}: ${content}`);
    }
    const { chromium } = await import(pathToFileURL(process.env.QA_PLAYWRIGHT).href);
    const browser = await chromium.launch({ executablePath: process.env.QA_EDGE, headless: true });
    try {
      const page = await browser.newPage();
      await page.goto("http://127.0.0.1:" + local.port + "/deals?view=management&rep=Jack&dealId=YEG-D-1051");
      const olivia = page.getByRole("heading", { name: "Olivia Martin", level: 1 });
      await olivia.waitFor();
      const assessment = page.getByRole("navigation", { name: "Deal workspace pages" }).getByRole("button", { name: /Assessment/ });
      await page.getByRole("button", { name: "Rep view", exact: true }).click();
      await assessment.click();
      await page.getByRole("heading", { name: "Aarav Sharma", level: 1 }).waitFor();
      await page.getByRole("button", { name: "Management", exact: true }).click();
      await assessment.click();
      await olivia.waitFor();
    } finally {
      await browser.close();
    }
    console.log("Local Deals navigation preserved the previously selected management deal.");
  } finally { await local.stop(); }
}

async function checkHostedRuntime(cwd, scratch) {
  const { close, form, project, providerFixture, reviewerA, reviewerB, tlsIngress } = await import("./fixtures/hosting-stage-one-http.mjs");
  const { checkHostedAccess, checkUnconfiguredHostedAuth } = await import("./fixtures/hosting-stage-one-access.mjs");
  const cert = spawnSync(process.env.QA_OPENSSL, ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1",
    "-keyout", join(scratch, "key.pem"), "-out", join(scratch, "cert.pem"), "-subj", "/CN=127.0.0.1", "-addext", "subjectAltName=IP:127.0.0.1"],
  { cwd: scratch, env: environment, windowsHide: true });
  assert.equal(cert.status, 0, "Local fixture certificate generation failed.");
  let upstream = 0;
  const ingress = await tlsIngress(scratch, () => upstream);
  const provider = await providerFixture();
  const invocation = [wrapper, "hosted", "start"];
  try {
    const missing = await start(cwd, invocation);
    upstream = missing.port;
    try {
      for (const path of ["/", "/gp-protection", "/api/pricelist", "/yello-energy-group-logo.jpg", "/prototype-sign-in"]) {
        assert.equal((await ingress.request(path)).status, 503, `Unconfigured hosted endpoint ${path}`);
      }
      await checkUnconfiguredHostedAuth(ingress, false);
    } finally { await missing.stop(); }
    const missingProvider = await start(cwd, invocation, { env: { YELLO_SALES_REVIEW_ORIGIN: ingress.origin } });
    upstream = missingProvider.port;
    try { await checkUnconfiguredHostedAuth(ingress, true); }
    finally { await missingProvider.stop(); }
    const env = {
      QA_SUPABASE_FIXTURE: provider.fixtureOrigin, SUPABASE_URL: project, SUPABASE_PUBLISHABLE_KEY: provider.key,
      YELLO_SALES_REVIEW_ORIGIN: ingress.origin, YELLO_SALES_REVIEWER_IDS: [reviewerA.id, reviewerB.id].join(","),
    };
    const preload = "scripts/fixtures/hosting-stage-one-provider-hook.mjs";
    const configured = await start(cwd, invocation, { env, preload });
    upstream = configured.port;
    const authNavigation = process.argv.includes("--auth-navigation");
    try { await collect("Hosted requests and Edge", () => checkHostedAccess(ingress, provider, authNavigation)); }
    finally { await configured.stop(); }

    const preview = {
      ...env, YELLO_SALES_REVIEW_ORIGIN: "vercel-preview", VERCEL: "1", VERCEL_ENV: "preview", VERCEL_TARGET_ENV: "preview",
      VERCEL_PROJECT_ID: "prj_wPPiZDXXXNGXMTiFi4U9ZyeyKeIC", VERCEL_URL: "yello-sales-review-1.vercel.app",
    };
    const previewOrigin = `https://${preview.VERCEL_URL}`;
    const host = preview.VERCEL_URL;
    const signIn = "/prototype-sign-in";
    const previewServer = await start(cwd, invocation, { env: preview, preload });
    upstream = previewServer.port;
    try {
      const before = { ...provider.stats };
      const page = await ingress.request(signIn, { headers: { host, accept: "text/html" } });
      assert.equal(page.status, 200);
      assert.match(page.body.toString(), /<h1>Sales CRM sign-in<\/h1>/);
      const signedOut = await ingress.request("/api/pricelist", { headers: { host } });
      assert.equal(signedOut.status, 401);
      assert.equal(JSON.parse(signedOut.body).code, "inactive");
      const wrongHost = await ingress.request(signIn, { headers: { host: "other-review.vercel.app" } });
      assert.equal(wrongHost.status, 403);
      assert.equal(JSON.parse(wrongHost.body).code, "origin");

      const submit = (origin) => ingress.request(signIn, {
        method: "POST", headers: { host, origin, "Content-Type": "application/x-www-form-urlencoded" },
        body: form(reviewerA.email),
      });
      const wrongOrigin = await submit(previewOrigin + "/");
      assert.equal(wrongOrigin.status, 403);
      assert.equal(JSON.parse(wrongOrigin.body).code, "origin");
      assert.deepEqual(provider.stats, before);

      const accepted = await submit(previewOrigin);
      assert.equal(accepted.status, 303);
      assert.equal(accepted.headers.location, previewOrigin + "/");
      assert.equal(provider.stats.signIns, before.signIns + 1);
      const cookie = accepted.headers["set-cookie"]?.[0]?.split(";", 1)[0];
      assert.ok(cookie, "The generated Preview sign-in must set a session cookie.");
      assert.equal((await ingress.request("/api/prototype-session", { headers: { host, cookie } })).status, 204);
    } finally { await previewServer.stop(); }

    const validCookie = provider.browserCookie(provider.mint(reviewerA));
    for (const [name, value] of [
      ["VERCEL_TARGET_ENV", "custom-qa"],
      ["YELLO_SALES_REVIEW_ORIGIN", undefined],
      ["VERCEL", undefined],
      ["VERCEL_ENV", "production"],
      ["VERCEL_PROJECT_ID", "prj_synthetic_wrong_project"],
      ["VERCEL_URL", "yello-sales-review.extra.vercel.app"],
    ]) {
      const invalid = { ...preview, [name]: value };
      const server = await start(cwd, invocation, { env: invalid, preload });
      upstream = server.port;
      try {
        const before = { ...provider.stats };
        const response = await ingress.request("/api/pricelist", { headers: { host: invalid.VERCEL_URL, cookie: validCookie } });
        assert.equal(response.status, 503, `Expected invalid or missing ${name} to fail closed.`);
        assert.equal(JSON.parse(response.body).code, "unavailable");
        assert.deepEqual(provider.stats, before, `Invalid or missing ${name} must stop before the provider.`);
      } finally { await server.stop(); }
    }
    console.log("Generated Preview origin accepted exact Host and Origin with synthetic sign-in and denied invalid runtime metadata.");

    // Rebuild the disposable hosted copy with source modules that throw if evaluated.
    for (const file of ["lib/pricing/pricing-service.ts", "app/gp-protection/gp-data.tsx"]) {
      const path = join(cwd, file);
      await writeFile(path, (await readFile(path, "utf8")) + '\nthrow new Error("Synthetic unavailable pricing source");\n');
    }
    await checked(cwd, [wrapper, "hosted", "build"]);
    const poisoned = await start(cwd, invocation, { env, preload });
    upstream = poisoned.port;
    try {
      const denied = provider.browserCookie(provider.mint({ id: "00000000-0000-4000-8000-000000000013" }));
      for (const path of ["/gp-protection", "/api/pricelist", "/api/pricing-options", "/api/deal-quote"]) {
        const submit = path === "/api/deal-quote";
        const options = submit ? { method: "POST", body: "invalid JSON", headers: { origin: ingress.origin } } : {};
        assert.equal((await ingress.request(path, options)).status, 401);
        assert.equal((await ingress.request(path, { ...options, headers: { ...options.headers, cookie: denied } })).status, 403);
        const active = provider.mint(reviewerA);
        active.verificationSequence = ["live", "inactive"];
        const document = path === "/gp-protection";
        const response = await ingress.request(path, { ...options, headers: {
          ...options.headers, cookie: provider.browserCookie(active), ...(document && { accept: "text/html" }),
        } });
        assert.deepEqual(active.verificationResults, ["live", "inactive"], `Expected separate Proxy and handler decisions on ${path}.`);
        if (document) {
          assert.equal(response.status, 307);
          assert.equal(new URL(response.headers.location, ingress.origin).pathname, "/prototype-sign-in");
        } else {
          assert.equal(response.status, 401);
          assert.equal(JSON.parse(response.body).code, "inactive");
        }
      }
      assert.doesNotMatch(poisoned.log(), /Synthetic unavailable pricing source/);
      console.log("Anonymous, excluded and Proxy-admitted/handler-denied requests never evaluated poisoned protected loaders.");
    } finally { await poisoned.stop(); }
  } finally {
    await close(provider.server);
    await close(ingress.ingress);
  }
}

const failures = [];
async function collect(name, test) {
  try {
    await test();
  } catch (error) {
    failures.push(name);
    console.error(`${name} failed:`, error.stack);
  }
}

if (!isPinnedWorker) {
  assert.equal(mode, "--launch-pin", "Start this suite through the trusted local plan launcher.");
  assert.match(pinnedCommit, /^[a-f0-9]{40,64}$/);
  assert.equal(git("rev-parse", "--verify", pinnedCommit + "^{commit}").trim(), pinnedCommit);
  console.log("Staging synthetic build inputs from commit", pinnedCommit);
  const scratch = await mkdtemp(join(tmpdir(), "yello-sales-hosting-stage-"));
  try {
    const first = join(scratch, "local-first");
    await mkdir(first);
    if (process.argv.includes("--fixtures")) await stageSources(workspace, pinnedCommit, first);
    else await stageWorkspace(pinnedCommit, first);
    const suite = join(first, "scripts/check-hosting-stage-one.mjs");
    const child = spawn(process.execPath, [suite, "--pinned-worker", workspace, pinnedCommit, scratch, ...process.argv.slice(4)], {
      cwd: first, env: environment, stdio: "inherit", windowsHide: true,
    });
    const [status] = await once(child, "exit");
    assert.equal(status, 0, "The pinned Sales verification failed.");
  } finally {
    if (dirname(scratch) === tmpdir()) await rm(scratch, { recursive: true, force: true });
  }
} else {
  const { checkSessionSql } = await import("./fixtures/hosting-stage-one-sql.mjs");
  await collect("Isolated PostgreSQL", checkSessionSql);
  const first = workspace;
  const second = join(pinnedScratch, "hosted-first");
  await collect("Approved source staging", () => checkSourceStaging(pinnedScratch));
  if (process.argv.includes("--hosted-runtime")) {
    await checked(first, [wrapper, "hosted", "build"]);
    await collect("Hosted runtime", () => checkHostedRuntime(first, pinnedScratch));
  } else if (!process.argv.includes("--fixtures")) {
    await assert.rejects(access(join(first, ".next")), { code: "ENOENT" });
    await assert.rejects(access(join(first, ".next-hosted")), { code: "ENOENT" });
    await collect("Clean standalone types", () => checkStandaloneTypes(first, "from a clean stage"));
    await checkProfileBuilds(first);
    await collect("Hosted public inventory", () => checkAssetInventory(first));
    await collect("Pilot and standalone types", () => checkPilotAndTypes(first, pinnedScratch));
    await collect("Local runtime", () => checkLocalRuntime(first));
    await collect("Hosted runtime", () => checkHostedRuntime(first, pinnedScratch));
    await mkdir(second);
    await stageWorkspace(pinnedCommit, second);
    await checkProfileBuilds(second, true);
  }
  assert.deepEqual(failures, [], "All independent Sales hosting stages must pass.");
}
