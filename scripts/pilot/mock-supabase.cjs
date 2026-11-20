const { appendFileSync } = require("node:fs");

const upstream = global.fetch;
const project = "https://bbkgwqoigmznxirztkii.supabase.co";
const manager = "mock.manager.session";
const rep = "mock.rep.session";
const expired = "mock.expired.session";
const revoked = "mock.revoked.session";
const repA = "10000000-0000-0000-0000-000000000002";
const repB = "10000000-0000-0000-0000-000000000003";
const roster = [{ user_id: repA, display_label: "Pilot Rep A" }, { user_id: repB, display_label: "Pilot Rep B" }];
const failures = new Map();
const leads = [
  { item_id: "13555686638", migration_ref: "MCRM 0001", sales_date: "2026-01-05", document_count: 6 },
  { item_id: "13555762598", migration_ref: "MCRM 0002", sales_date: "2026-05-05", document_count: 17 },
].map((record) => ({ ...record, source_status: "Open", bill_amount: null, lead_status: null,
  owner_id: null, owner_label: null, lead_cost: null, revision: "1", asset_id: "private-document-canary" }));

function result(status, body = {}) { return Response.json(body, { status }); }

global.fetch = async function (input, init) {
  const url = new URL(typeof input === "string" || input instanceof URL ? input : input.url);
  if (url.origin !== project) return upstream(input, init);
  const headers = new Headers(init?.headers);
  const path = url.pathname;
  const token = headers.get("Authorization")?.slice(7);
  const role = token === manager ? "management" : token === rep ? "rep" : undefined;
  const body = JSON.parse(init?.body ?? "{}");
  appendFileSync(process.env.MOCK_REST_LOG, JSON.stringify({ path, role, cache: init?.cache, via: init?.method }) + "\n");
  if (headers.get("apikey") !== "sb_publishable_test_only" || init?.cache !== "no-store" || init?.redirect !== "error") return result(500);
  if (path === "/auth/v1/token" && url.searchParams.get("grant_type") === "password") {
    if (body.password !== "mock-password-canary") {
      const count = (failures.get(body.email) ?? 0) + 1;
      failures.set(body.email, count);
      return result(count > 2 ? 429 : 400, { message: "auth-error-canary" });
    }
    const access_token = { "manager@example.invalid": manager, "rep@example.invalid": rep, "revoked@example.invalid": revoked }[body.email];
    return access_token ? result(200, { access_token, expires_in: 900, refresh_token: "private-refresh-canary" }) : result(400);
  }
  if (path === "/auth/v1/logout" && url.searchParams.get("scope") === "local") return new Response(null, { status: 204 });
  if (token === expired) return result(401);
  if (!role) return result(403);
  if (path.endsWith("_role")) return result(200, role);
  if (path.endsWith("_rep_choices")) return role === "management" ? result(200, roster) : result(403);
  const lead = leads.find((row) => row.item_id === body.p_item_id);
  if (path.endsWith("_leads")) {
    if (!path.endsWith(`_${role}_leads`)) return result(403);
    const visible = leads.filter((row) => (!body.p_item_id || row === lead) && (role === "management" || row.owner_id === repA));
    return result(200, visible.map((row) => role === "management" ? row : { ...row, lead_cost: "restricted-cost-canary" }));
  }
  if (path.endsWith("_status") || path.endsWith("_owner") || path.endsWith("_cost")) {
    if (!lead || (role === "rep" && (!path.endsWith("_status") || lead.owner_id !== repA))) return result(403);
    if (lead.revision !== body.p_expected) return result(409);
    if (path.endsWith("_status")) {
      if (!(role === "management" && body.p_status === null) && !["New Lead", "Working On It", "Nurture"].includes(body.p_status)) return result(400);
      lead.lead_status = body.p_status;
    }
    if (path.endsWith("_owner")) {
      lead.owner_id = body.p_owner;
      lead.owner_label = roster.find((entry) => entry.user_id === body.p_owner)?.display_label ?? null;
    }
    if (path.endsWith("_cost")) lead.lead_cost = body.p_cost;
    lead.revision = String(Number(lead.revision) + 1);
    return result(200, lead.revision);
  }
  return result(500);
};
