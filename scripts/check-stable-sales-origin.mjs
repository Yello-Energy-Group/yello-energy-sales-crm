// Run after pnpm build:prototype:hosted. Loopback only, no provider credentials.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { request } from "node:http";
import { once } from "node:events";
import { createServer } from "node:net";

const stable = "yello-energy-sales-crm-git-codex-sign-5d0ffb-yello-energy-group.vercel.app";
const signIn = "/prototype-sign-in";
const probe = createServer();
probe.listen(0, "127.0.0.1");
await once(probe, "listening");
const { port } = probe.address();
await new Promise(resolve => probe.close(resolve));

function visit(host, path, origin) {
  return new Promise((resolve, reject) => {
    const req = request({ hostname: "127.0.0.1", port, path, method: origin ? "POST" : "GET",
      headers: { host, accept: "text/html", ...(origin ? { origin } : {}) } }, res => {
      let body = "";
      res.setEncoding("utf8").on("data", part => body += part);
      res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body }));
    });
    req.on("error", reject);
    req.setTimeout(8000, () => req.destroy(new Error("Local request timed out")));
    req.end();
  });
}

for (const build of ["one", "two"]) {
  const generated = `sales-fixture-${build}.vercel.app`;
  const server = spawn(process.execPath, ["scripts/full-prototype.mjs", "hosted", "start", "--port", String(port)], {
    windowsHide: true,
    env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, NODE_ENV: "production",
      NEXT_TELEMETRY_DISABLED: "1", YELLO_SALES_REVIEW_ORIGIN: "vercel-preview",
      VERCEL: "1", VERCEL_ENV: "preview", VERCEL_TARGET_ENV: "preview",
      VERCEL_PROJECT_ID: "prj_wPPiZDXXXNGXMTiFi4U9ZyeyKeIC",
      VERCEL_GIT_COMMIT_REF: "codex/signed-sales-handoff", VERCEL_URL: generated,
      SUPABASE_URL: "https://bbkgwqoigmznxirztkii.supabase.co",
      SUPABASE_PUBLISHABLE_KEY: "sb_publishable_fixture",
      YELLO_SALES_REVIEWER_IDS: "00000000-0000-4000-8000-000000000001" }
  });
  try {
    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error("Server failed to start")), 15000);
      server.stdout.on("data", chunk => {
        if (/Ready in/i.test(chunk.toString())) { clearTimeout(timeout); resolve(); }
      });
      server.once("exit", () => { clearTimeout(timeout); reject(new Error("Unexpected exit")); });
      server.stderr.pipe(process.stderr);
    });
    const page = await visit(stable, signIn);
    assert.equal(page.status, 200);
    assert.match(page.body, /Sales CRM sign-in/);
    const bookmark = await visit(generated, signIn + "?discard=1");
    assert.equal(bookmark.status, 303);
    assert.equal(bookmark.headers.location, "https://" + stable + signIn);
    assert.equal(bookmark.headers["set-cookie"], undefined);
    assert.equal((await visit(stable, "/api/prototype-session")).status, 401);
    assert.equal((await visit(generated, "/api/prototype-session")).status, 403);
    assert.equal((await visit(generated, signIn, "https://" + generated)).status, 403);
    assert.equal((await visit(stable, signIn, "https://" + generated)).status, 403);
    assert.equal((await visit("other.vercel.app", signIn)).status, 403);
    console.log("PASS stable Sales origin for build", build);
  } finally {
    if (server.exitCode === null) {
      const done = once(server, "exit");
      server.kill();
      await done;
    }
  }
}
