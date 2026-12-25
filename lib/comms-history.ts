import type { CommissionPlanId } from "./commissions.mjs";

export type RawCommsStatus = "Review" | "Approved" | "Held" | "Cancelled";
export type PaymentStatus = "Non-Payable" | "Ready for Payment" | "Paid";

type CommsChange =
  | { field: "Approval status"; next: RawCommsStatus }
  | { field: "Payment status"; next: PaymentStatus }
  | { field: "Month balance"; next: "Confirmed" }
  | { field: "Comms criteria"; next: string; plan: CommissionPlanId; effectiveFrom: string };

export type CommsChangeDraft = CommsChange & { target: string; previous: string };
export type CommsHistoryEntry = CommsChangeDraft & { id: string; order: number; at: string; actor: string };

export const commsHistoryPrefix = "yeg-comms-history:";

export function readCommsHistory() {
  const entries: CommsHistoryEntry[] = [];
  for (let index = 0; index < localStorage.length; index++) {
    const key = localStorage.key(index);
    if (!key?.startsWith(commsHistoryPrefix)) continue;
    const stored = localStorage.getItem(key);
    if (stored) entries.push(JSON.parse(stored) as CommsHistoryEntry);
  }
  return entries.sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
}

export async function appendCommsHistory(change: CommsChangeDraft, reviewedEntries: readonly CommsHistoryEntry[]) {
  function commit() {
    const current = readCommsHistory();
    if (current.length !== reviewedEntries.length || current.at(-1)?.id !== reviewedEntries.at(-1)?.id) {
      throw new Error("Comms changed in another tab. Close this review and check the latest values.");
    }
    const entry: CommsHistoryEntry = {
      ...change, id: crypto.randomUUID(), order: (current.at(-1)?.order ?? 0) + 1,
      at: new Date().toISOString(), actor: "Management preview",
    };
    localStorage.setItem(commsHistoryPrefix + entry.id, JSON.stringify(entry));
    return [...current, entry];
  }

  return navigator.locks ? navigator.locks.request(commsHistoryPrefix, commit) : commit();
}
