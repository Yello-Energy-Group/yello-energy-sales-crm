export type PilotRole = "management" | "rep";

export const pilotStatuses = ["New Lead", "Working On It", "Nurture"] as const;
export type PilotWriteStatus = typeof pilotStatuses[number];
export type PilotStatus = PilotWriteStatus | "Qualified" | "Rejected";

export function isWriteStatus(value: unknown): value is PilotWriteStatus {
  return pilotStatuses.some((status) => status === value);
}

export function isTerminalStatus(value: unknown): value is "Qualified" | "Rejected" {
  return value === "Qualified" || value === "Rejected";
}

export const unavailablePilotItem = "unavailable";

export function isPilotItem(value: unknown): value is string {
  return value === "13555686638" || value === "13555762598";
}

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
}

export function isRevision(value: unknown): value is string {
  return typeof value === "string" && /^[1-9][0-9]{0,18}$/.test(value) && BigInt(value) <= BigInt("9223372036854775807");
}

export function pilotPath(role: PilotRole, item?: string, run?: string, notice?: string) {
  const query = new URLSearchParams();
  if (item) query.set("leadId", item);
  if (run) query.set("run", run);
  if (notice) query.set("notice", notice);
  const path = role === "management" ? "/lead-management" : "/rep-leads";
  return query.size ? `${path}?${query}` : path;
}
