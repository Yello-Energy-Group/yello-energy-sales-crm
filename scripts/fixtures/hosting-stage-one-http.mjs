import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import { createServer as createHttp, request as forwardHttp } from "node:http";
import { createServer as createHttps, request as requestHttps } from "node:https";
import { connect } from "node:tls";
import { setTimeout as pause } from "node:timers/promises";

const identity = (suffix) => `00000000-0000-4000-8000-0000000000${suffix}`;
export const reviewerA = { email: "reviewer-a@example.test", id: identity("11") };
export const reviewerB = { email: "reviewer-b@example.test", id: identity("12") };
export const excluded = { email: "reviewer-excluded@example.test", id: identity("13") };
const fixturePassword = "synthetic review password";
const approvedKey = "sb_publishable_stage_one_fixture";
const cookieName = "__Host-yello_sales_prototype";
export const form = (email) => new URLSearchParams({ email, password: fixturePassword }).toString();
export const project = "https://bbkgwqoigmznxirztkii.supabase.co";
const json = (response, status, value, headers = {}) => response.writeHead(status, { "Content-Type": "application/json", ...headers }).end(JSON.stringify(value));

export async function listen(server) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return server.address().port;
}

export async function close(server) {
  server.closeAllConnections();
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
}

export async function providerFixture() {
  const sessions = new Map();
  const stats = { signIns: 0, verifications: 0, logouts: 0 };
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  function mint(user, seconds = 300) {
    const sessionId = randomUUID();
    const expiry = Math.floor(Date.now() / 1000) + seconds;
    const token = [encode({ alg: "HS256", typ: "JWT" }), encode({ sub: user.id, session_id: sessionId, exp: expiry }), encode(randomUUID())].join(".");
    const session = { user, sessionId, expiry, token, cutoff: null, retire: "normal", retired: false, unavailable: false, verificationResults: [] };
    sessions.set(token, session);
    return session;
  }
  function holdVerification(session, cutoffAfterCapture) {
    const captured = Promise.withResolvers();
    const delivered = Promise.withResolvers();
    const proceed = Promise.withResolvers();
    session.verificationHold = { captured, delivered, proceed, cutoffAfterCapture };
    return { captured: captured.promise, delivered: delivered.promise, release: proceed.resolve };
  }
  const server = createHttp(async (request, response) => {
    try {
      if (request.headers.apikey !== approvedKey || request.method !== "POST") return json(response, 403, {});
      const parts = [];
      for await (const chunk of request) parts.push(chunk);
      const body = JSON.parse(Buffer.concat(parts).toString("utf8"));
      const session = sessions.get(request.headers.authorization?.slice("Bearer ".length));
      if (request.url === "/auth/v1/token?grant_type=password") {
        stats.signIns += 1;
        if (body.email === "throttle@example.test") return json(response, 429, { code: "over_request_rate_limit" }, { "Retry-After": "11" });
        if (body.email === "outage@example.test") return json(response, 503, {});
        const user = [reviewerA, reviewerB, excluded].find(({ email }) => email === body.email);
        if (!user || body.password !== fixturePassword) return json(response, 400, { error_code: "invalid_credentials" });
        return json(response, 200, { access_token: mint(user).token });
      }
      if (request.url === "/rest/v1/rpc/yello_sales_prototype_session") {
        stats.verifications += 1;
        if (session?.unavailable) return json(response, 503, {});
        if (session?.verify401) return json(response, 401, { code: session.verify401 });
        if (!session || session.expiry * 1000 <= Date.now()) return json(response, 401, { code: "PGRST301" });
        const hold = session.verificationHold;
        delete session.verificationHold;
        const capturedAt = Date.now();
        if (hold?.cutoffAfterCapture) session.cutoff = new Date(capturedAt + hold.cutoffAfterCapture).toISOString();
        const inactive = session.verificationSequence?.shift() === "inactive" ||
          session.retired || (session.cutoff && Date.parse(session.cutoff) <= capturedAt);
        const snapshot = inactive ? null : { actor: session.user.id, session_id: session.sessionId, expires_at: session.expiry, not_after: session.cutoff };
        session.verificationResults.push(snapshot ? "live" : "inactive");
        if (hold) {
          hold.captured.resolve({ snapshot, capturedAt });
          await Promise.race([hold.proceed.promise, pause(4000, undefined, { ref: false })]);
        }
        json(response, 200, snapshot);
        hold?.delivered.resolve({ snapshot, deliveredAt: Date.now() });
        return;
      }
      if (request.url === "/auth/v1/logout?scope=local") {
        stats.logouts += 1;
        if (!session || session.retired) return json(response, 404, { error_code: "session_not_found" });
        if (session.retire === "ambiguous401") return json(response, 401, {});
        if (session.retire === "ambiguous404") return json(response, 404, {});
        if (session.retire === "unavailable") return json(response, 503, {});
        session.retired = true;
        return response.writeHead(204).end();
      }
      return json(response, 404, {});
    } catch {
      if (!response.headersSent) return json(response, 500, {});
      response.end();
    }
  });
  const port = await listen(server);
  return {
    server, stats, mint, holdVerification, fixtureOrigin: `http://127.0.0.1:${port}`, key: approvedKey,
    session: (token) => sessions.get(token),
    browserCookie: (session) => `${cookieName}=${session.token}`,
    cookieName,
  };
}

export async function tlsIngress(fixtureDir, getUpstream) {
  const [key, cert] = await Promise.all([readFile(fixtureDir + "/key.pem"), readFile(fixtureDir + "/cert.pem")]);
  const ingress = createHttps({ key, cert }, (request, response) => {
    const signIn = request.method === "POST" && request.url?.split("?", 1)[0] === "/prototype-sign-in";
    const length = request.headers["content-length"];
    let bytes = 0;
    const chunks = [];
    let ended = false;
    const reject = (status) => {
      if (ended) return;
      ended = true;
      clearTimeout(deadline);
      response.writeHead(status, { "Connection": "close", "Cache-Control": "private, no-store" }).end();
      request.resume();
    };
    const deadline = setTimeout(() => reject(408), 1000);
    if (signIn && !/^[1-9]\d*$/.test(length ?? "")) return reject(400);
    const limit = signIn ? 8192 : 1024 * 1024;
    if (Number(length) > limit) return reject(413);
    request.on("error", () => reject(400));
    request.on("data", (chunk) => {
      bytes += chunk.length;
      if (bytes > limit) return reject(413);
      if (!ended) chunks.push(chunk);
    });
    request.on("end", () => {
      if (ended) return;
      if (length && bytes !== Number(length)) return reject(400);
      ended = true;
      clearTimeout(deadline);
      const port = getUpstream();
      if (!port) return response.writeHead(503).end();
      const headers = { ...request.headers, "x-forwarded-proto": "https", "x-forwarded-host": request.headers.host };
      const forward = forwardHttp({ hostname: "127.0.0.1", port, path: request.url, method: request.method, headers }, (result) => {
        response.writeHead(result.statusCode, result.headers);
        result.pipe(response);
      });
      forward.on("error", () => { if (!response.headersSent) response.writeHead(502); response.end(); });
      forward.end(chunks.length ? Buffer.concat(chunks) : undefined);
    });
  });
  const port = await listen(ingress);
  const origin = `https://127.0.0.1:${port}`;
  const request = (path, { method = "GET", headers = {}, body } = {}) => new Promise((resolve, reject) => {
    const outbound = requestHttps(origin + path, {
      method, rejectUnauthorized: false,
      headers: { ...Object.fromEntries(Object.entries(headers).filter(([, value]) => value !== undefined)),
        ...(body !== undefined && { "Content-Length": Buffer.byteLength(body) }) },
    }, (incoming) => {
      const parts = [];
      incoming.on("data", (chunk) => parts.push(chunk));
      incoming.on("end", () => resolve({ status: incoming.statusCode, headers: incoming.headers, body: Buffer.concat(parts) }));
      incoming.on("error", reject);
    });
    outbound.setTimeout(15000, () => outbound.destroy(new Error("TLS QA request timed out.")));
    outbound.on("error", reject);
    outbound.end(body);
  });
  async function incompleteSignIn(path = "/prototype-sign-in", cookie) {
    const socket = connect({ host: "127.0.0.1", port, rejectUnauthorized: false });
    await once(socket, "secureConnect");
    const start = Date.now();
    const cookieHeader = cookie ? "Cookie: " + cookie + "\r\n" : "";
    try {
      socket.write(`POST ${path} HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\nOrigin: ${origin}\r\n${cookieHeader}Content-Type: application/x-www-form-urlencoded\r\nContent-Length: 90\r\nConnection: close\r\n\r\nemail=`);
      const [chunk] = await once(socket, "data");
      assert.match(chunk.toString("ascii"), /^HTTP\/1.1 408 /);
      assert.ok(Date.now() - start < 2500, "Incomplete form must terminate at the fixture ingress deadline.");
    } finally {
      socket.destroy();
    }
  }
  return { ingress, origin, request, incompleteSignIn };
}
