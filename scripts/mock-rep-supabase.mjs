import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const provider = "https://bbkgwqoigmznxirztkii.supabase.co";
const sessions = new Map();
const nativeFetch = globalThis.fetch;
const cases = {
  a: { displayName: "Test Sales Rep A", leadId: "PL-TEST-001", client: "Test Client A" },
  b: { displayName: "Test Sales Rep B", leadId: "PL-TEST-002", client: "Test Client B" },
  inactive: { inactive: true },
  grantoutage: { grantOutage: true },
  empty: { displayName: "Test Sales Rep Empty" },
  unavailable: { displayName: "Test Sales Rep Unavailable", readFailure: true },
  membershipoutage: { displayName: "Test Sales Rep Membership Outage", membershipOutage: true },
  retry: { displayName: "Test Sales Rep Retry", failFirstLogout: true },
  expiry: { displayName: "Test Sales Rep Expiry", failFirstLogout: true, lifetime: 5 },
  lostlogout: { displayName: "Test Sales Rep Lost Logout", loseLogoutResponse: true },
  providerexpired: { displayName: "Test Sales Rep Provider Expiry", providerExpired: true },
};

globalThis.fetch = async (input, init) => {
  const request = new Request(input, init);
  const url = new URL(request.url);
  if (url.hostname === "127.0.0.1" || url.hostname === "localhost") return nativeFetch(input, init);
  assert.equal(url.origin, provider, "Test server must use the approved origin through the mock");
  assert.equal(request.headers.get("apikey"), "sb_publishable_http_test");
  assert.equal(request.cache, "no-store");
  assert.equal(request.redirect, "error");

  if (url.pathname === "/auth/v1/token") {
    assert.equal(request.method, "POST");
    assert.equal(url.search, "?grant_type=password");
    assert.equal(request.headers.get("authorization"), null);
    const { email, password } = await request.json();
    const scenario = cases[email.replace(/@example\.invalid$/, "")];
    if (!scenario || password !== "mock password") return Response.json({ error_code: "invalid_credentials" }, { status: 400 });
    if (scenario.grantOutage) return Response.json({ error_code: "unexpected_failure" }, { status: 503 });
    const exp = Math.floor(Date.now() / 1_000) + (scenario.lifetime ?? 3_600);
    const claim = Buffer.from(JSON.stringify({ iss: `${provider}/auth/v1`, session_id: randomUUID(), exp })).toString("base64url");
    const token = `mock.${claim}.signature`;
    sessions.set(token, { ...scenario, exp, signOutCount: 0, membershipReads: 0 });
    return Response.json({ access_token: token, refresh_token: "MOCK_REFRESH_DO_NOT_RETAIN" });
  }

  const token = request.headers.get("authorization")?.replace(/^Bearer /, "");
  const session = sessions.get(token);
  if (url.pathname === "/auth/v1/logout") {
    assert.equal(request.method, "POST");
    assert.equal(url.search, "?scope=local");
    if (!session) return Response.json({ code: "session_not_found" }, { status: 403 });
    if (session.providerExpired || session.exp <= Date.now() / 1_000) {
      sessions.delete(token);
      return new Response(null, { status: 401, headers: { "x-sb-error-code": "session_expired" } });
    }
    session.signOutCount++;
    if (session.failFirstLogout && session.signOutCount === 1) throw new TypeError("Simulated network interruption");
    sessions.delete(token);
    if (session.loseLogoutResponse) throw new TypeError("Simulated lost response after provider logout");
    return new Response(null, { status: 204 });
  }

  assert.equal(request.method, "GET");
  if (session?.exp <= Date.now() / 1_000) return Response.json({ code: "PGRST303" }, { status: 401 });
  if (url.pathname === "/rest/v1/yello_rep_memberships") {
    assert.equal(url.searchParams.get("select"), "display_name");
    if (session?.membershipOutage && session.membershipReads++ > 0) return Response.json({}, { status: 503 });
    return Response.json(session && !session.inactive ? [{ display_name: session.displayName, forbidden: "MOCK_FORBIDDEN" }] : []);
  }

  assert.equal(url.pathname, "/rest/v1/yello_rep_leads");
  assert.equal(url.searchParams.get("select"), "lead_id,client_display_name,lead_status,next_action");
  assert.equal(url.searchParams.get("order"), "lead_id.asc");
  if (session?.readFailure) return Response.json({}, { status: 503 });
  const leadFilter = url.searchParams.get("lead_id");
  return Response.json(session?.leadId && (!leadFilter || leadFilter === `eq.${session.leadId}`) ? [{
    lead_id: session.leadId,
    client_display_name: session.client,
    lead_status: "New Lead",
    next_action: "Review the enquiry",
    assigned_rep_id: "MOCK_FORBIDDEN",
    supplier_cost: "MOCK_FORBIDDEN",
  }] : []);
};
