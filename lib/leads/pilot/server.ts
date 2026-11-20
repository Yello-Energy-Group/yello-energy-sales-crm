import "server-only";
import { isLocalDemoId, localDemoRows } from "./local-demo";
import { leadPilotEnabled } from "./mode";
import { isPilotItem, isRevision, isTerminalStatus, isUuid, isWriteStatus, type PilotRole, type PilotStatus, type PilotWriteStatus } from "./values";

const projectOrigin = "https://bbkgwqoigmznxirztkii.supabase.co";
export const pilotCookie = "yello_lead_pilot";
export const privateHeaders = { "Cache-Control": "private, no-store, max-age=0", "Referrer-Policy": "same-origin" };

type Configuration = { appOrigin: string; key: string; secure: boolean };

export function pilotConfig(): Configuration | null {
  const appOrigin = process.env.YELLO_PILOT_APP_ORIGIN;
  const key = process.env.YELLO_PILOT_PUBLISHABLE_KEY;
  if (!leadPilotEnabled || process.env.YELLO_PILOT_SUPABASE_URL !== projectOrigin || !appOrigin || !key || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(key)) return null;
  try {
    const url = new URL(appOrigin);
    if (url.origin !== appOrigin || (url.protocol !== "https:" && !(url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)))) return null;
    return { appOrigin, key, secure: url.protocol === "https:" };
  } catch {
    return null;
  }
}

export class PilotFailure extends Error {
  constructor(public readonly outcome: "session" | "forbidden" | "stale" | "invalid" | "unavailable") { super(outcome); }
}

export function validToken(value: unknown): value is string {
  return typeof value === "string" && value.length <= 3800 && /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(value);
}

function upstream(config: Configuration, path: string, body: Record<string, unknown>, token?: string) {
  const headers = new Headers({ apikey: config.key, "Content-Type": "application/json" });
  if (token) headers.set("Authorization", `Bearer ${token}`);
  return fetch(`${projectOrigin}${path}`, {
    method: "POST", headers, body: JSON.stringify(body), cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8_000),
  });
}

export async function login(config: Configuration, email: string, password: string) {
  try {
    const response = await upstream(config, "/auth/v1/token?grant_type=password", { email, password });
    if (response.status === 429) {
      console.warn("lead_pilot_auth throttled");
      return { outcome: "throttled" } as const;
    }
    if (response.ok) {
      const body = asObject(await response.json());
      if (validToken(body.access_token) && typeof body.expires_in === "number" && Number.isSafeInteger(body.expires_in) && body.expires_in > 0) {
        return { outcome: "success", token: body.access_token, maxAge: Math.min(body.expires_in, 3600) } as const;
      }
    }
  } catch {
    // Leave upstream transport and response details out of logs.
  }
  console.warn("lead_pilot_auth failed");
  return { outcome: "login" } as const;
}

export async function logout(config: Configuration, token: string) {
  try {
    await upstream(config, "/auth/v1/logout?scope=local", {}, token);
  } catch {
    // The caller clears this browser's cookie even if Auth is unavailable.
  }
}

async function rpc(config: Configuration, token: string, name: string, parameters: Record<string, unknown> = {}): Promise<unknown> {
  try {
    const response = await upstream(config, `/rest/v1/rpc/yello_pilot_${name}`, parameters, token);
    if (!response.ok) {
      if (response.status === 401) throw new PilotFailure("session");
      if (response.status === 403) throw new PilotFailure("forbidden");
      if (response.status === 409) throw new PilotFailure("stale");
      if (response.status === 400) throw new PilotFailure("invalid");
      throw new PilotFailure("unavailable");
    }
    return await response.json();
  } catch (error) {
    if (error instanceof PilotFailure) throw error;
    throw new PilotFailure("unavailable");
  }
}

function asObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new PilotFailure("unavailable");
  return value as Record<string, unknown>;
}

function rows(value: unknown) {
  if (!Array.isArray(value)) throw new PilotFailure("unavailable");
  return value.map(asObject);
}

export async function pilotRole(config: Configuration, token: string): Promise<PilotRole> {
  const role = await rpc(config, token, "role");
  if (role !== "rep" && role !== "management") throw new PilotFailure("forbidden");
  return role;
}

export type RepLead = {
  itemId: string;
  migrationRef: string;
  sourceStatus: string;
  salesDate: string | null;
  localDemo?: boolean;
  billAmount: string | null;
  documentCount: number;
  status: PilotStatus | null;
  revision: string;
};

export type ManagementLead = RepLead & { ownerId: string | null; ownerLabel: string | null; leadCost: string | null };
export type PilotRep = { id: string; label: string };

function repLead(row: Record<string, unknown>): RepLead {
  const { item_id, migration_ref, source_status, sales_date, bill_amount, document_count, lead_status, revision } = row;
  if (!isPilotItem(item_id) || typeof migration_ref !== "string" || typeof source_status !== "string" ||
      typeof sales_date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(sales_date) ||
      (bill_amount !== null && typeof bill_amount !== "string") ||
      typeof document_count !== "number" || !Number.isInteger(document_count) || !isRevision(revision) ||
      (lead_status !== null && !isWriteStatus(lead_status) && !isTerminalStatus(lead_status))) throw new PilotFailure("unavailable");
  return { itemId: item_id, migrationRef: migration_ref, sourceStatus: source_status, salesDate: sales_date,
    billAmount: bill_amount, documentCount: document_count, status: lead_status, revision };
}

function managementLead(row: Record<string, unknown>): ManagementLead {
  const { owner_id, owner_label, lead_cost } = row;
  if ((owner_id !== null && !isUuid(owner_id)) || (owner_label !== null && typeof owner_label !== "string") ||
      (lead_cost !== null && typeof lead_cost !== "string")) throw new PilotFailure("unavailable");
  return { ...repLead(row), ownerId: owner_id, ownerLabel: owner_label, leadCost: lead_cost };
}

export async function pilotLeads(config: Configuration, token: string, role: "rep", itemId?: string): Promise<RepLead[]>;
export async function pilotLeads(config: Configuration, token: string, role: "management", itemId?: string, includeLocalDemo?: boolean): Promise<ManagementLead[]>;
export async function pilotLeads(config: Configuration, token: string, role: PilotRole, itemId?: string, includeLocalDemo = false) {
  const localEnabled = includeLocalDemo && role === "management" && !!process.env.YELLO_LOCAL_DEMO_DB;
  if (itemId !== undefined && !isPilotItem(itemId) && !(localEnabled && isLocalDemoId(itemId))) return [];
  const result = rows(await rpc(config, token, `${role}_leads`, itemId === undefined ? {} : { p_item_id: itemId }));
  if (itemId !== undefined && (result.length > 1 || result.some((row) => row.item_id !== itemId))) throw new PilotFailure("unavailable");
  if (role === "rep") return result.map(repLead);
  const hosted = result.map(managementLead);
  if (!localEnabled) return hosted;
  return [...hosted, ...localDemoRows(itemId)].sort((a, b) => a.migrationRef.localeCompare(b.migrationRef));
}

export async function pilotReps(config: Configuration, token: string): Promise<PilotRep[]> {
  return rows(await rpc(config, token, "rep_choices")).map(({ user_id, display_label }) => {
    if (!isUuid(user_id) || typeof display_label !== "string") throw new PilotFailure("unavailable");
    return { id: user_id, label: display_label };
  });
}

export type PilotEdit = { field: "status"; value: PilotWriteStatus | null } | { field: "owner" | "cost"; value: string | null };

export async function editPilotLead(config: Configuration, token: string, item: string, revision: string, edit: PilotEdit, run?: string) {
  const parameters: Record<string, string | null> = { p_item_id: item, p_expected: revision, [`p_${edit.field}`]: edit.value };
  if (run && edit.field !== "cost") parameters.p_run = run;
  const next = await rpc(config, token, `set_${edit.field}`, parameters);
  if (!isRevision(next) || BigInt(next) !== BigInt(revision) + BigInt(1)) throw new PilotFailure("unavailable");
  return next;
}
