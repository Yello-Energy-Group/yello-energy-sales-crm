import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const provider = "https://bbkgwqoigmznxirztkii.supabase.co";
const sessions = new Map();
const nativeFetch = globalThis.fetch;
const repAId = "12ab1234-0001-4000-8000-000000000001";
const repBId = "12ab1234-0002-4000-8000-000000000002";
const inactiveRepId = "12ab1234-0003-4000-8000-000000000003";
const managerEmail = "sales-allocation-manager@example.test";
const demo = {
  lead_id: "PL-TEST-ALLOC-001",
  client_display_name: "Test Allocation Prospect",
  lead_status: "New Lead",
  next_action: "Awaiting assignment",
  restricted: "MOCK_FORBIDDEN",
};
let allocation;
const cases = {
  a: { displayName: "Test Sales Rep A", leadId: "PL-TEST-001", client: "Test Client A", userId: repAId },
  b: { displayName: "Test Sales Rep B", leadId: "PL-TEST-002", client: "Test Client B", userId: repBId },
  inactive: { inactive: true },
  grantoutage: { grantOutage: true },
  empty: { displayName: "Test Sales Rep Empty" },
  unavailable: { displayName: "Test Sales Rep Unavailable", readFailure: true },
  membershipoutage: { displayName: "Test Sales Rep Membership Outage", membershipOutage: true },
  retry: { displayName: "Test Sales Rep Retry", failFirstLogout: true },
  expiry: { displayName: "Test Sales Rep Expiry", failFirstLogout: true, lifetime: 5 },
  lostlogout: { displayName: "Test Sales Rep Lost Logout", loseLogoutResponse: true },
  providerexpired: { displayName: "Test Sales Rep Provider Expiry", providerExpired: true },
  [managerEmail]: { allocator: true, displayName: "Test Sales Allocation Manager" },
  dual: { allocator: true, activeRep: true, displayName: "Test Dual Membership" },
  allocationdown: { allocator: true, workspaceOutage: true, assignOutage: true, displayName: "Test Manager Outage" },
  nochoices: { allocator: true, noChoices: true, displayName: "Test Manager No Choices" },
  managerrevoked: { allocator: true, revokedDuringUse: true, displayName: "Test Manager Revocation" },
  olddeployment: { displayName: "Test Sales Rep A", leadId: "PL-TEST-001", client: "Test Client A", oldDeployment: true },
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

  if (session?.exp <= Date.now() / 1_000) return Response.json({ code: "PGRST303" }, { status: 401 });
  if (url.pathname.startsWith("/rest/v1/rpc/")) {
    assert.equal(request.method, "POST");
    assert.equal(request.headers.get("content-type"), "application/json");
    assert.ok(token, "RPCs must forward the user session");
    const payload = await request.json();
    const authDenied = () => Response.json({ code: "42501" }, { status: 403 });
    const unavailable = () => Response.json({ code: "PGRST000" }, { status: 503 });
    switch (url.pathname.split("/").at(-1)) {
      case "yello_sales_director_identity":
        assert.deepEqual(payload, {});
        if (session?.oldDeployment) return Response.json({ code: "PGRST202" }, { status: 404 });
        return Response.json(null);
      case "yello_allocator_identity":
        assert.deepEqual(payload, {});
        return Response.json(session?.allocator && !session.activeRep ? session.displayName : null);
      case "yello_allocation_workspace":
        assert.deepEqual(payload, {});
        if (!session?.allocator || session.revokedDuringUse) return authDenied();
        if (session.workspaceOutage) return unavailable();
        return Response.json({
          leads: allocation ? [] : [demo],
          reps: session.noChoices ? [] : [
            { user_id: repAId, display_name: cases.a.displayName, email: "MOCK_FORBIDDEN" },
            { user_id: repBId, display_name: cases.b.displayName, email: "MOCK_FORBIDDEN" },
          ],
          permissions: "MOCK_FORBIDDEN",
        });
      case "yello_assign_lead":
        if (!session?.allocator || session.revokedDuringUse) return authDenied();
        assert.deepEqual(Object.keys(payload).sort(), [
          "p_contact_deadline", "p_expected_status", "p_handover_note", "p_lead_id", "p_rep_id",
        ]);
        if (session.assignOutage) return unavailable();
        if (payload.p_rep_id === inactiveRepId) return Response.json("rep-unavailable");
        if (allocation || payload.p_lead_id !== demo.lead_id || payload.p_expected_status !== demo.lead_status) {
          return Response.json("stale");
        }
        assert.doesNotMatch(payload.p_handover_note, /\r/);
        assert.ok(payload.p_handover_note.length <= 500 && payload.p_handover_note === payload.p_handover_note.trim());
        allocation = {
          rep: payload.p_rep_id,
          note: payload.p_handover_note,
          deadline: payload.p_contact_deadline === null ? null
            : new Date(payload.p_contact_deadline).toISOString().replace(".000Z", "+00:00"),
        };
        return Response.json("assigned");
      case "yello_rep_allocation_notices":
        if (session?.oldDeployment) return Response.json({ code: "PGRST202" }, { status: 404 });
        if (!session || session.allocator || session.inactive) return authDenied();
        assert.ok(Object.keys(payload).every((key) => key === "p_lead_id"));
        return Response.json(allocation && allocation.rep === session.userId &&
          (!payload.p_lead_id || payload.p_lead_id === demo.lead_id) ? [{
            lead_id: demo.lead_id,
            assigned_at: "2026-11-26T23:00:00.123456+00:00",
            contact_deadline: allocation.deadline,
            manager_id: "MOCK_FORBIDDEN",
          }] : []);
      default:
        assert.fail("Unexpected RPC in signed-in app");
    }
  }

  assert.equal(request.method, "GET");
  if (url.pathname === "/rest/v1/yello_rep_memberships") {
    assert.equal(url.searchParams.get("select"), "display_name");
    if (session?.membershipOutage && session.membershipReads++ > 0) return Response.json({}, { status: 503 });
    return Response.json(session && !session.inactive && (!session.allocator || session.activeRep)
      ? [{ display_name: session.displayName, forbidden: "MOCK_FORBIDDEN" }] : []);
  }

  assert.equal(url.pathname, "/rest/v1/yello_rep_leads");
  assert.equal(url.searchParams.get("select"), "lead_id,client_display_name,lead_status,next_action");
  assert.equal(url.searchParams.get("order"), "lead_id.asc");
  if (session?.readFailure) return Response.json({}, { status: 503 });
  const leadFilter = url.searchParams.get("lead_id");
  const records = [];
  if (session?.leadId && (!leadFilter || leadFilter === `eq.${session.leadId}`)) {
    records.push({
      lead_id: session.leadId,
      client_display_name: session.client,
      lead_status: "New Lead",
      next_action: "Review the enquiry",
      assigned_rep_id: "MOCK_FORBIDDEN",
      supplier_cost: "MOCK_FORBIDDEN",
    });
  }
  if (allocation && session?.userId === allocation.rep && (!leadFilter || leadFilter === `eq.${demo.lead_id}`)) {
    records.push({ ...demo, next_action: allocation.note });
  }
  return Response.json(records);
};
