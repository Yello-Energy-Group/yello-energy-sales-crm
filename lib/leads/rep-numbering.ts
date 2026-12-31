export const referenceLabels = {
  L: "Leads allocated", LQ: "Leads qualified", LR: "Leads rejected", LN: "Leads moved to nurture",
  D: "Deals created", DW: "Deals won", DS: "Sales submitted", DL: "Deals lost", DN: "Deals moved to nurture",
} as const;
export type Kind = keyof typeof referenceLabels;

export function stageCode(stage: string): Kind | undefined {
  switch (stage) {
    case "Qualified": return "LQ";
    case "Rejected": return "LR";
    case "Nurture": return "LN";
    case "Sale Won": return "DW";
    case "Sale Lost": return "DL";
    case "Deal Nurture": return "DN";
  }
}

export function latestRepNumbers(rep: string, year: string) {
  const { counters = {} } = JSON.parse(localStorage.getItem("yeg-sales-numbering-v1") ?? "{}");
  return (Object.keys(referenceLabels) as Kind[]).map(code => {
    const value = counters[JSON.stringify([rep, year, code])];
    return { code, label: referenceLabels[code], latest: value ? code + String(value).padStart(3, "0") : "—" };
  });
}

export function allocationYear(at: string) {
  return new Intl.DateTimeFormat("en-AU", { year: "numeric", timeZone: "Australia/Sydney" }).format(new Date(at));
}

export function reservedRepNumbers(): Record<string, string> {
  if (typeof window === "undefined") return {};
  return JSON.parse(localStorage.getItem("yeg-sales-numbering-v1") ?? "{}").numbers ?? {};
}

// The prototype stores records on this device. Web Locks serialise reservations across tabs.
// A record key can reclaim its reservation if its save is retried.
export function reserveRepNumber(kind: Kind, recordKey: string, rep: string, at: string): Promise<string> {
  if (!rep.trim() || rep === "Unassigned") throw new Error("Select a rep before assigning a number.");
  return navigator.locks.request("yeg-sales-numbering", () => {
    const storageKey = "yeg-sales-numbering-v1";
    const ledger: { numbers: Record<string, string>; counters: Record<string, number> } =
      JSON.parse(localStorage.getItem(storageKey) ?? '{"numbers":{},"counters":{}}');
    const key = kind + ":" + recordKey;
    if (ledger.numbers[key]) return ledger.numbers[key];
    const year = allocationYear(at);
    const group = JSON.stringify([rep, year, kind]);
    const sequence = Math.max(ledger.counters[group] ?? 0, (Number(year) - 2027) * 500) + 1;
    const suffix = Number(year) < 2027 && (kind === "L" || kind === "D")
      ? kind + String(sequence).padStart(4, "0")
      : kind + "-" + String(sequence).padStart(3, "0");
    const number = rep + "-" + year.slice(-2) + "-" + suffix;
    ledger.numbers[key] = number;
    ledger.counters[group] = sequence;
    localStorage.setItem(storageKey, JSON.stringify(ledger));
    return number;
  });
}

export function annualLeadAllocations(
  leads: readonly { id: string; leadOwner: string; leadCreationDate: string }[],
  transfers: readonly { record: { id: string; kind: string }; assignedTo: string; at: string }[],
  year: string,
) {
  const counts = new Map<string, Set<string>>();
  function add(rep: string, id: string, at: string) {
    if (!rep || rep === "Unassigned" || allocationYear(at) !== year) return;
    const ids = counts.get(rep) ?? new Set<string>();
    ids.add(id);
    counts.set(rep, ids);
  }
  for (const lead of leads) add(lead.leadOwner, lead.id, lead.leadCreationDate);
  for (const event of transfers) if (event.record.kind === "Lead") add(event.assignedTo, event.record.id, event.at);
  return counts;
}
