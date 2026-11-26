import { randomUUID } from "node:crypto";

const origin = "https://bbkgwqoigmznxirztkii.supabase.co";
const membershipTable = "/rest/v1/yello_rep_memberships";
const leadTable = "/rest/v1/yello_rep_leads";
const workspaceRpc = "/rest/v1/rpc/yello_allocation_workspace";
const assignRpc = "/rest/v1/rpc/yello_assign_lead";
const noticesRpc = "/rest/v1/rpc/yello_rep_allocation_notices";
const allocationLead = "PL-TEST-ALLOC-001";
const membershipColumns = ["display_name"];
const leadColumns = ["lead_id", "client_display_name", "lead_status", "next_action"];
const sessions = new Set();

class CheckFailure extends Error {}

function check(condition, message) {
  if (!condition) throw new CheckFailure(message);
}

const key = process.env.SUPABASE_PUBLISHABLE_KEY;
const fixtures = [
  { label: "QA A", email: process.env.YELLO_REP_QA_A_EMAIL, password: process.env.YELLO_REP_QA_A_PASSWORD,
    displayName: "Test Sales Rep A", leadId: "PL-TEST-001" },
  { label: "QA B", email: process.env.YELLO_REP_QA_B_EMAIL, password: process.env.YELLO_REP_QA_B_PASSWORD,
    displayName: "Test Sales Rep B", leadId: "PL-TEST-002" },
];

async function request(path, { method = "GET", token, body } = {}) {
  const headers = new Headers({ apikey: key });
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (body) {
    headers.set("Content-Type", "application/json");
  }
  return fetch(new URL(path, origin), {
    method, headers, body: body ? JSON.stringify(body) : undefined,
    cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10_000),
  }).catch(() => { throw new CheckFailure("Could not reach the approved Supabase project"); });
}

async function signIn(fixture) {
  const response = await request("/auth/v1/token?grant_type=password", {
    method: "POST", body: { email: fixture.email, password: fixture.password },
  });
  check(response.ok, `${fixture.label} sign-in failed (HTTP ${response.status})`);
  const { access_token: token } = await response.json();
  check(typeof token === "string", "Auth response did not include an access token");
  sessions.add(token);
  const { iss, sub: userId, exp, role } = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8"));
  check(iss === `${origin}/auth/v1` && role === "authenticated" &&
    typeof userId === "string" && typeof exp === "number", `${fixture.label} returned unexpected Auth claims`);
  return { label: fixture.label, displayName: fixture.displayName, leadId: fixture.leadId, token, userId, exp };
}

function records(table, columns, token, filter = {}) {
  return request(`${table}?${new URLSearchParams({ select: columns.join(","), ...filter })}`, { token });
}

async function noRows(response, label) {
  check(response.ok, `${label} was not an authorised empty read (HTTP ${response.status})`);
  const rows = await response.json();
  check(Array.isArray(rows) && rows.length === 0, `${label} returned unexpected rows`);
}

async function denied(response, label) {
  check([401, 403].includes(response.status), `${label} was not denied (HTTP ${response.status})`);
  const error = await response.json();
  check(error?.code === "42501", `${label} did not fail at the database privilege boundary`);
}

async function readOwn(table, columns, rep, column, value, filter = {}) {
  const response = await records(table, columns, rep.token, filter);
  check(response.ok, `${rep.label} own read failed (HTTP ${response.status})`);
  const rows = await response.json();
  check(Array.isArray(rows) && rows.length === 1 && rows[0]?.[column] === value &&
    Object.keys(rows[0]).length === columns.length && columns.every((name) => Object.hasOwn(rows[0], name)),
  `${rep.label} did not receive exactly its expected fixture and allowed columns`);
}

async function checkActive(rep, other) {
  await readOwn(membershipTable, membershipColumns, rep, "display_name", rep.displayName);
  await readOwn(leadTable, leadColumns, rep, "lead_id", rep.leadId, { lead_id: `eq.${rep.leadId}` });
  await noRows(await records(membershipTable, membershipColumns, rep.token, { display_name: `eq.${other.displayName}` }), `${rep.label} other membership`);
  await noRows(await records(leadTable, leadColumns, rep.token, { lead_id: `eq.${other.leadId}` }), `${rep.label} other lead`);
}

function rpc(path, token, body = {}) {
  return request(path, { method: "POST", token, body });
}

async function checkAllocationFixture(rep, canRead) {
  const filter = { lead_id: `eq.${allocationLead}` };
  const notices = await rpc(noticesRpc, rep.token, { p_lead_id: allocationLead });
  if (!canRead) {
    await noRows(await records(leadTable, leadColumns, rep.token, filter), `${rep.label} allocation fixture`);
    await noRows(notices, `${rep.label} allocation notice`);
    return;
  }

  await readOwn(leadTable, leadColumns, rep, "lead_id", allocationLead, filter);
  check(notices.ok, `${rep.label} could not read its allocation notice (HTTP ${notices.status})`);
  const rows = await notices.json();
  check(Array.isArray(rows) && rows.length === 1 && rows[0]?.lead_id === allocationLead &&
    typeof rows[0]?.assigned_at === "string" && Number.isFinite(Date.parse(rows[0].assigned_at)) &&
    (rows[0].contact_deadline === null ||
      (typeof rows[0].contact_deadline === "string" && Number.isFinite(Date.parse(rows[0].contact_deadline)))) &&
    Object.keys(rows[0]).length === 3, `${rep.label} did not receive exactly the minimal allocation notice`);
}

async function checkWrites(rep) {
  // Duplicate keys and filters that match no fixtures keep the probes non-destructive.
  const absent = `PL-TEST-WRITE-${randomUUID()}`;
  for (const [table, filter, update, duplicate] of [
    [membershipTable, { display_name: `eq.${absent}` }, { display_name: absent },
      { user_id: rep.userId, display_name: rep.displayName, active: true }],
    [leadTable, { lead_id: `eq.${absent}` }, { next_action: absent },
      { lead_id: rep.leadId, assigned_rep_id: rep.userId, client_display_name: absent, lead_status: "New Lead", next_action: absent }],
  ]) {
    await denied(await request(table, { method: "POST", token: rep.token, body: duplicate }), `POST ${table}`);
    await denied(await request(`${table}?${new URLSearchParams(filter)}`, { method: "PATCH", token: rep.token, body: update }), `PATCH ${table}`);
    await denied(await request(`${table}?${new URLSearchParams(filter)}`, { method: "DELETE", token: rep.token }), `DELETE ${table}`);
  }
}

function logout(token) {
  return request("/auth/v1/logout?scope=local", { method: "POST", token });
}

async function checkLive() {
  check(process.argv.includes("--live"), "Add --live to run this test against the approved test project");
  const expectations = process.argv.filter((argument) => argument.startsWith("--allocation="));
  const allocation = expectations[0]?.split("=")[1];
  check(expectations.length === 1 && ["unassigned", "a", "b"].includes(allocation),
    "Specify the demo fixture expectation with --allocation=unassigned, --allocation=a or --allocation=b");
  const inactiveB = process.argv.includes("--inactive-b");
  check(!inactiveB || allocation !== "b", "QA B must be active to verify its allocation");
  check(/^sb_publishable_[A-Za-z0-9_-]+$/.test(key ?? ""), "Supply the approved project's publishable key in SUPABASE_PUBLISHABLE_KEY");
  check(fixtures.every(({ email, password }) => email && password) && fixtures[0].email !== fixtures[1].email,
    "Supply both dedicated QA accounts through the documented environment variables");

  const repA = await signIn(fixtures[0]);
  const repB = await signIn(fixtures[1]);
  check(repA.userId !== repB.userId, "The approved QA accounts must be distinct");
  await checkActive(repA, repB);
  await checkAllocationFixture(repA, allocation === "a");
  if (inactiveB) {
    await noRows(await records(membershipTable, membershipColumns, repB.token), "Inactive QA B membership");
    await noRows(await records(leadTable, leadColumns, repB.token), "Inactive QA B leads");
    await denied(await rpc(noticesRpc, repB.token, { p_lead_id: allocationLead }), "Inactive QA B notice");
  } else {
    await checkActive(repB, repA);
    await checkAllocationFixture(repB, allocation === "b");
  }

  // The absent reference keeps any unexpected write permission non-destructive.
  const attempt = {
    p_lead_id: `PL-TEST-PROBE-${randomUUID()}`, p_expected_status: "New Lead", p_rep_id: repA.userId,
    p_handover_note: "Synthetic permission probe", p_contact_deadline: null,
  };
  for (const [label, token] of [["Anonymous", undefined], ["QA A", repA.token], ["QA B", repB.token]]) {
    await denied(await rpc(workspaceRpc, token), `${label} allocator workspace`);
    await denied(await rpc(assignRpc, token, attempt), `${label} assignment RPC`);
  }
  await denied(await rpc(noticesRpc, undefined, { p_lead_id: allocationLead }), "Anonymous allocation notice");

  await denied(await records(membershipTable, membershipColumns), "Anonymous membership read");
  await denied(await records(leadTable, leadColumns), "Anonymous lead read");
  for (const column of ["user_id", "active"]) {
    await denied(await records(membershipTable, [column], repA.token), `Membership column ${column}`);
  }
  await denied(await records(leadTable, ["assigned_rep_id"], repA.token), "Lead ownership column");
  await checkWrites(repA);

  const signOut = await logout(repA.token);
  check(signOut.status === 204, `QA A local logout was not confirmed (HTTP ${signOut.status})`);
  sessions.delete(repA.token);
  for (const [table, columns] of [[membershipTable, membershipColumns], [leadTable, leadColumns]]) {
    check(repA.exp > Date.now() / 1_000, "QA A token expired before the revoked session was tested");
    const response = await records(table, columns, repA.token);
    check(repA.exp > Date.now() / 1_000, "QA A token expired while the revoked session was tested");
    if (![401, 403].includes(response.status)) await noRows(response, `Revoked QA A session on ${table}`);
  }
  const revokedNotice = await rpc(noticesRpc, repA.token, { p_lead_id: allocationLead });
  check([401, 403].includes(revokedNotice.status), "Revoked QA A retained access to allocation notices");
  if (!inactiveB) await checkActive(repB, repA);
}

try {
  await checkLive();
  console.log("Hosted Sales Rep row scope, privilege and revoked-session checks passed.");
} catch (error) {
  // Provider responses can contain account information. Print only our own fixed messages.
  console.error(error instanceof CheckFailure ? error.message : "Hosted Sales Rep checks could not parse a provider response.");
  process.exitCode = 1;
} finally {
  for (const token of sessions) {
    const response = await logout(token).catch(() => null);
    if (response?.status !== 204) {
      console.error("A test session could not be confirmed signed out.");
      process.exitCode = 1;
    }
  }
}
