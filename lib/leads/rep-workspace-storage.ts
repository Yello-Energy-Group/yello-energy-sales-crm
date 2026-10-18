import type { LeadStatus, LeadSummary } from "./lead-management";

export const REP_WORKSPACE_STORAGE_KEY = "yello-rep-lead-workspace-v1";

export type StoredLeadWorkspace = Pick<LeadSummary, "id" | "clientName" | "contact" | "email" | "leadStatus" | "bookDateTime">;

export function loadRepWorkspace(): Record<string, StoredLeadWorkspace> {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(window.localStorage.getItem(REP_WORKSPACE_STORAGE_KEY) ?? "{}") as Record<string, StoredLeadWorkspace>;
  } catch {
    return {};
  }
}

export function saveRepWorkspace(leads: LeadSummary[]) {
  if (typeof window === "undefined") return;
  const stored = Object.fromEntries(leads.map((lead) => [lead.id, {
    id: lead.id,
    clientName: lead.clientName,
    contact: lead.contact,
    email: lead.email,
    leadStatus: lead.leadStatus,
    bookDateTime: lead.bookDateTime,
  }] satisfies [string, StoredLeadWorkspace]));
  window.localStorage.setItem(REP_WORKSPACE_STORAGE_KEY, JSON.stringify(stored));
}

export function updateStoredLead(leadId: string, update: Partial<Pick<StoredLeadWorkspace, "leadStatus" | "bookDateTime">>, fallback?: StoredLeadWorkspace) {
  if (typeof window === "undefined") return;
  const workspace = loadRepWorkspace();
  const existing = workspace[leadId] ?? fallback;
  if (!existing) return;
  workspace[leadId] = { ...existing, ...update };
  window.localStorage.setItem(REP_WORKSPACE_STORAGE_KEY, JSON.stringify(workspace));
}

export function isStoredLeadStatus(value: unknown): value is LeadStatus {
  return typeof value === "string";
}
