import "server-only";

const providerOrigin = "https://bbkgwqoigmznxirztkii.supabase.co";
const leadColumns = "lead_id,client_display_name,lead_status,next_action";
const leadStatuses = ["New Lead", "Working On It", "Qualified", "Nurture", "Rejected"] as const;

export type Lead = {
  lead_id: string;
  client_display_name: string;
  lead_status: typeof leadStatuses[number];
  next_action: string;
};

type Result<T> = { kind: "ok"; value: T } | { kind: "denied" | "unavailable" };
type RpcResult = Result<unknown> | { kind: "missing" | "invalid" };

export type SalesIdentity = { name: string; role: "rep" | "allocator" | "director" };
export type RepChoice = { user_id: string; display_name: string };
type AllocationWorkspace = { leads: Lead[]; reps: RepChoice[] };
export type AllocationRequest = {
  p_lead_id: string;
  p_expected_status: Lead["lead_status"];
  p_rep_id: string;
  p_handover_note: string;
  p_contact_deadline: string | null;
};
export type AllocationNotice = {
  lead_id: string;
  assigned_at: string;
  contact_deadline: string | null;
};

export function publishableKey() {
  const key = process.env.SUPABASE_PUBLISHABLE_KEY?.trim();
  return key && /^sb_publishable_[A-Za-z0-9_-]+$/.test(key) ? key : undefined;
}

function providerFetch(path: string, options: RequestInit, accessToken?: string) {
  const key = publishableKey();
  if (!key) throw new Error("Missing Supabase publishable key");

  const headers = new Headers(options.headers);
  headers.set("apikey", key);
  if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);

  return fetch(`${providerOrigin}${path}`, {
    ...options,
    headers,
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(8_000),
  });
}

export function accessExpiry(token: string) {
  const parts = token.split(".");
  if (token.length > 3_800 || parts.length !== 3 || !parts.every((part) => /^[A-Za-z0-9_-]+$/.test(part))) return null;

  try {
    // Expiry is a local bound only. Identity comes from the user-scoped RLS read.
    const claims = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    if (claims.iss !== `${providerOrigin}/auth/v1` ||
        typeof claims.session_id !== "string" ||
        !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(claims.session_id) ||
        !Number.isSafeInteger(claims.exp) || claims.exp < 0 || claims.exp > 253402300799) return null;
    return claims.exp * 1_000;
  } catch {
    return null;
  }
}

async function authErrorCode(response: Response) {
  const header = response.headers.get("x-sb-error-code");
  if (header) return header;
  const body = await response.json().catch(() => null);
  if (typeof body?.code === "string") return body.code;
  if (typeof body?.error_code === "string") return body.error_code;
  return undefined;
}

export async function passwordGrant(email: string, password: string): Promise<Result<string>> {
  try {
    const response = await providerFetch("/auth/v1/token?grant_type=password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    if (!response.ok) {
      const code = await authErrorCode(response);
      return code && ["invalid_credentials", "email_not_confirmed", "user_banned"].includes(code)
        ? { kind: "denied" }
        : { kind: "unavailable" };
    }
    const body = await response.json();
    const token: unknown = body?.access_token;
    if (typeof token !== "string" || (accessExpiry(token) ?? 0) <= Date.now()) return { kind: "unavailable" };
    return { kind: "ok", value: token };
  } catch {
    return { kind: "unavailable" };
  }
}

export async function revokeCurrentSession(accessToken: string): Promise<"confirmed" | "gone" | "unavailable"> {
  try {
    const response = await providerFetch("/auth/v1/logout?scope=local", { method: "POST" }, accessToken);
    if (response.status === 204) return "confirmed";
    if (response.status >= 400 && response.status < 500) {
      const code = await authErrorCode(response);
      if (code === "session_not_found" || code === "session_expired") return "gone";
    }
    return "unavailable";
  } catch {
    return "unavailable";
  }
}

async function readRecords(table: string, query: URLSearchParams, accessToken: string): Promise<Result<unknown[]>> {
  try {
    const response = await providerFetch(`/rest/v1/${table}?${query}`, {}, accessToken);
    const body = await response.json();
    if (response.status === 401 && ["PGRST301", "PGRST303"].includes(body?.code)) return { kind: "denied" };
    return response.ok && Array.isArray(body) ? { kind: "ok", value: body } : { kind: "unavailable" };
  } catch {
    return { kind: "unavailable" };
  }
}

export async function callRpc(
  operation: "yello_sales_training" | "yello_sales_deals" | "yello_sales_activity" | "yello_sales_dashboard" | "yello_sales_commissions" | "yello_save_sales_work" | "yello_sales_director_identity" | "yello_access_requests" | "yello_request_sales_access" | "yello_confirm_sales_access"
    | "yello_price_quotes" | "yello_submit_price_request" | "yello_decide_price_request"
    | "yello_sales_documents" | "yello_sales_document_content" | "yello_completed_sales" | "yello_allocator_identity" | "yello_allocation_workspace" | "yello_assign_lead" | "yello_rep_allocation_notices",
  accessToken: string,
  body: Record<string,string | number | null> = {},
): Promise<RpcResult> {
  try {
    const response = await providerFetch(`/rest/v1/rpc/${operation}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }, accessToken);
    const payload = await response.json();
    if (response.ok) return { kind: "ok", value: payload };
    if (response.status === 401 && ["PGRST301", "PGRST303"].includes(payload?.code)) return { kind: "denied" };
    if ((response.status === 401 || response.status === 403) && payload?.code === "42501") return { kind: "denied" };
    if (response.status === 404 && payload?.code === "PGRST202") return { kind: "missing" };
    if (response.status === 400 && payload?.code === "22023") return { kind: "invalid" };
    return { kind: "unavailable" };
  } catch {
    return { kind: "unavailable" };
  }
}

async function readRepIdentity(accessToken: string): Promise<Result<string>> {
  const result = await readRecords("yello_rep_memberships", new URLSearchParams({ select: "display_name" }), accessToken);
  if (result.kind !== "ok") return result;
  if (result.value.length === 0) return { kind: "denied" };
  const row = result.value[0];
  if (result.value.length === 1 && row && typeof row === "object" && "display_name" in row &&
      typeof row.display_name === "string" && row.display_name.trim()) {
    return { kind: "ok", value: row.display_name };
  }
  return { kind: "unavailable" };
}

export async function readSalesIdentity(accessToken: string): Promise<Result<SalesIdentity>> {
  const director = await callRpc("yello_sales_director_identity", accessToken);
  if (director.kind === "ok" && director.value !== null) {
    return typeof director.value === "string" && director.value.trim()
      ? { kind: "ok", value: { name: director.value, role: "director" } } : { kind: "unavailable" };
  }
  if (director.kind !== "ok" && director.kind !== "missing") {
    return { kind: director.kind === "denied" ? "denied" : "unavailable" };
  }
  const rep = await readRepIdentity(accessToken);
  if (rep.kind === "ok") return { kind: "ok", value: { name: rep.value, role: "rep" } };
  if (rep.kind !== "denied") return rep;

  const allocator = await callRpc("yello_allocator_identity", accessToken);
  if (allocator.kind === "denied" || allocator.kind === "missing") return { kind: "denied" };
  if (allocator.kind === "ok") {
    if (allocator.value === null) return { kind: "denied" };
    if (typeof allocator.value === "string" && allocator.value.trim()) {
      return { kind: "ok", value: { name: allocator.value, role: "allocator" } };
    }
  }
  return { kind: "unavailable" };
}

export function salesLanding(role: SalesIdentity["role"]) {
  return role === "rep" ? "/rep-leads" : "/lead-management";
}

export function isLeadId(id: string) {
  return /^[A-Za-z0-9][A-Za-z0-9-]{0,79}$/.test(id);
}

export function isLeadStatus(value: unknown): value is Lead["lead_status"] {
  return leadStatuses.some((status) => value === status);
}

function parseLeads(rows: unknown[]) {
  const leads: Lead[] = [];
  for (const row of rows) {
    if (!row || typeof row !== "object" ||
        !("lead_id" in row) || typeof row.lead_id !== "string" || !isLeadId(row.lead_id) ||
        !("client_display_name" in row) || typeof row.client_display_name !== "string" ||
        !("lead_status" in row) || !isLeadStatus(row.lead_status) ||
        !("next_action" in row) || typeof row.next_action !== "string") return null;
    leads.push({
      lead_id: row.lead_id,
      client_display_name: row.client_display_name,
      lead_status: row.lead_status,
      next_action: row.next_action,
    });
  }
  return leads;
}

export async function readAssignedLeads(accessToken: string, leadId?: string): Promise<Result<Lead[]>> {
  const query = new URLSearchParams({ select: leadColumns, order: "lead_id.asc" });
  if (leadId) query.set("lead_id", `eq.${leadId}`);
  const result = await readRecords("yello_rep_leads", query, accessToken);
  if (result.kind !== "ok") return result;

  const leads = parseLeads(result.value);
  if (!leads || (leadId && (leads.length > 1 || leads.some((lead) => lead.lead_id !== leadId)))) {
    return { kind: "unavailable" };
  }
  return { kind: "ok", value: leads };
}

export function isRepId(value: string) {
  return /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(value);
}

export async function readAllocationWorkspace(accessToken: string): Promise<Result<AllocationWorkspace>> {
  const result = await callRpc("yello_allocation_workspace", accessToken);
  if (result.kind === "denied") return { kind: "denied" };
  if (result.kind !== "ok" || !result.value || typeof result.value !== "object" ||
      !("leads" in result.value) || !Array.isArray(result.value.leads) ||
      !("reps" in result.value) || !Array.isArray(result.value.reps)) return { kind: "unavailable" };

  const leads = parseLeads(result.value.leads);
  if (!leads) return { kind: "unavailable" };
  const reps: RepChoice[] = [];
  for (const row of result.value.reps) {
    if (!row || typeof row.user_id !== "string" || !isRepId(row.user_id) ||
        typeof row.display_name !== "string" || !row.display_name.trim()) return { kind: "unavailable" };
    reps.push({ user_id: row.user_id, display_name: row.display_name });
  }
  return { kind: "ok", value: { leads, reps } };
}

export async function assignLead(accessToken: string, allocation: AllocationRequest) {
  const result = await callRpc("yello_assign_lead", accessToken, allocation);
  if (result.kind === "ok" &&
      (result.value === "assigned" || result.value === "stale" || result.value === "rep-unavailable")) return result.value;
  if (result.kind === "denied" || result.kind === "invalid") return result.kind;
  return "unavailable";
}

function isTimestamp(value: unknown): value is string {
  return typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value) &&
    Number.isFinite(Date.parse(value));
}

export async function readAllocationNotices(accessToken: string, leadId?: string): Promise<Result<AllocationNotice[]>> {
  const result = await callRpc("yello_rep_allocation_notices", accessToken, leadId ? { p_lead_id: leadId } : {});
  // Existing test deployments can serve rep leads before the additive migration is applied.
  if (result.kind === "missing") return { kind: "ok", value: [] };
  if (result.kind === "denied") return { kind: "denied" };
  if (result.kind !== "ok" || !Array.isArray(result.value)) return { kind: "unavailable" };

  const notices: AllocationNotice[] = [];
  for (const row of result.value) {
    if (!row || typeof row.lead_id !== "string" || !isLeadId(row.lead_id) ||
        (leadId && row.lead_id !== leadId) || !isTimestamp(row.assigned_at) ||
        (row.contact_deadline !== null && !isTimestamp(row.contact_deadline))) return { kind: "unavailable" };
    notices.push({ lead_id: row.lead_id, assigned_at: row.assigned_at, contact_deadline: row.contact_deadline });
  }
  if (leadId && notices.length > 1) return { kind: "unavailable" };
  return { kind: "ok", value: notices };
}
