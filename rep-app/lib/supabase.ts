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

export async function readRepIdentity(accessToken: string): Promise<Result<string>> {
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

export function isLeadId(id: string) {
  return /^[A-Za-z0-9][A-Za-z0-9-]{0,79}$/.test(id);
}

function isLeadStatus(value: unknown): value is Lead["lead_status"] {
  return leadStatuses.some((status) => value === status);
}

export async function readAssignedLeads(accessToken: string, leadId?: string): Promise<Result<Lead[]>> {
  const query = new URLSearchParams({ select: leadColumns, order: "lead_id.asc" });
  if (leadId) query.set("lead_id", `eq.${leadId}`);
  const result = await readRecords("yello_rep_leads", query, accessToken);
  if (result.kind !== "ok") return result;

  const leads: Lead[] = [];
  for (const row of result.value) {
    if (!row || typeof row !== "object" ||
        !("lead_id" in row) || typeof row.lead_id !== "string" || !isLeadId(row.lead_id) ||
        !("client_display_name" in row) || typeof row.client_display_name !== "string" ||
        !("lead_status" in row) || !isLeadStatus(row.lead_status) ||
        !("next_action" in row) || typeof row.next_action !== "string") return { kind: "unavailable" };
    leads.push({
      lead_id: row.lead_id,
      client_display_name: row.client_display_name,
      lead_status: row.lead_status,
      next_action: row.next_action,
    });
  }

  if (leadId && (leads.length > 1 || leads.some((lead) => lead.lead_id !== leadId))) return { kind: "unavailable" };
  return { kind: "ok", value: leads };
}
