import type { Notification } from "./notifications";
import type { Deal } from "./preview-deals";

const prefix = (rep: string) => `yeg-deal-reminder-v1:${encodeURIComponent(rep)}:`;

export function saveDealReminder(deal: Deal, action: string, date: Date) {
  const id = prefix(deal.rep) + crypto.randomUUID();
  const item: Notification = {
    id, title: `Deal reminder · ${deal.client}`, message: action, at: date.toISOString(),
    href: `/deals?${new URLSearchParams({ rep: deal.rep, dealId: deal.id })}`,
  };
  localStorage.setItem(id, JSON.stringify(item));
}

export function dueDealReminders(rep: string, now: number): Notification[] {
  const items: Notification[] = [];
  for (const key of Object.keys(localStorage)) {
    if (!key.startsWith(prefix(rep))) continue;
    try {
      const item = JSON.parse(localStorage.getItem(key) ?? "null");
      if (item?.id === key && Date.parse(item.at) <= now) items.push(item);
    } catch { continue; }
  }
  return items.concat(dealWork(rep).filter(item => !item.done && item.reminder && Date.parse(item.reminder) <= now)
    .map(item => ({ id: "work-reminder:" + item.id, title: "Deal reminder · " + item.client, message: item.action, at: item.reminder!, href: workLink(item) })));
}

export type DealWorkItem = {
  assessment?: { route?: string[]; funnelAnswers?: Record<string, { choice: string; note: string }>; stageReflections?: Record<string, { impression: string; note: string }>; funnelBranches?: Record<string, string>; outcomeReason?: { outcome: string; reason: string }; words: string; impact: string; missing: string; bundle: string; agreement: string; trigger?: string; approach?: string; cue?: string; reply?: string; close?: string; strategy?: string; checkpoint?: number; stage: string; system: string };
  id: string; rep: string; dealId: string; client: string; created: string;
  note: string; type: string; action: string; activity?: string; actor?: string; changes?: { at:string; done:boolean }[]; calendar?: string; reminder?: string; done?: boolean;
};

const workPrefix = "yeg-rep-deal-work-v1:";
export function dealWork(rep: string): DealWorkItem[] {
  const prefix = workPrefix + encodeURIComponent(rep) + ":";
  return Object.keys(localStorage).filter(key => key.startsWith(prefix)).flatMap(key => {
    try {
      const item = JSON.parse(localStorage.getItem(key) ?? "null");
      return item?.rep === rep && typeof item.id === "string" ? [item as DealWorkItem] : [];
    } catch { return []; }
  }).sort((a, b) => b.created.localeCompare(a.created));
}
export function writeDealWork(item: DealWorkItem) {
  localStorage.setItem(workPrefix + encodeURIComponent(item.rep) + ":" + item.id, JSON.stringify(item));
  window.dispatchEvent(new Event("deal-work-changed"));
}
export function workLink(item: DealWorkItem) {
  return "/deals?" + new URLSearchParams({rep: item.rep, dealId: item.dealId});
}

export type DealDashboardDraft = {
  rep: string; dealId: string; client: string; management: boolean;
  dates?: Record<string,string>; type: string; note: string; action: string; timeframeReason: string; decisionDate: string;
};
export function readDealDraft(key: string | null): DealDashboardDraft | null {
  if (!key) return null;
  try { return JSON.parse(sessionStorage.getItem("deal-dashboard:" + key) || "null"); }
  catch { return null; }
}
