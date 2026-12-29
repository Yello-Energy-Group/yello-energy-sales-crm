import type { DealStage } from "./preview-deals";

export const dealStatuses = ["New Deal", "Assessment", "Proposal Sent", "Follow Up", "Deal Nurture", "Sale Won", "Sale Lost"] as const;
export type DealStatus = typeof dealStatuses[number];
export const dealNurtureReasons = ["Timeframe", "No Response"] as const;
export type DealNurtureReason = typeof dealNurtureReasons[number];

const dealStatusLabels: Record<DealStage, DealStatus> = {
  "New Deal": "New Deal",
  "Project Assessment": "Assessment",
  "Prepare Proposal": "Assessment",
  "Proposal Sent": "Proposal Sent",
  "Follow Up": "Follow Up",
  Negotiation: "Follow Up",
  Timeframe: "Deal Nurture",
  "No Response": "Deal Nurture",
  "Sale Won": "Sale Won",
  "Sale Lost": "Sale Lost",
};

export function dealStatusLabel(stage: DealStage): DealStatus {
  return dealStatusLabels[stage];
}

export function dealStatusWithReason(stage: DealStage) {
  const label = dealStatusLabel(stage);
  return stage === "Timeframe" || stage === "No Response" ? label + " · " + stage : label;
}

export type DealOutcome = "Won" | "Nurture" | "Lost";

export type StoredDealOutcome = {
  dealId: string;
  repName: string;
  dealStage: string;
  outcome: DealOutcome | null;
  updatedAt: string | null;
};

export function dealIdForLead(leadId: string) {
  return "DEAL-" + (leadId.match(/\d+$/)?.[0] ?? leadId);
}

export const dealOutcomeStorageKey = (dealId: string) => `yeg-deal-outcome:${dealId}`;

export function dealOutcomeFromStage(stage: string): DealOutcome | null {
  if (stage === "Sale Won") return "Won";
  if (stage === "Timeframe") return "Nurture";
  if (stage === "Sale Lost") return "Lost";
  return null;
}

export function findWonDeal<T extends { id: string; leadId?: string; rep: string; stage: string; wonAt?: string; updatedAt?: string }>(
  deals: readonly T[],
  leadId: string,
  rep: string,
  dealId?: string | null,
): T | undefined {
  return deals.filter((deal) => deal.stage === "Sale Won" && deal.leadId === leadId && deal.rep === rep && (!dealId || deal.id === dealId))
    .sort((first, second) => (second.wonAt ?? second.updatedAt ?? "").localeCompare(first.wonAt ?? first.updatedAt ?? ""))[0];
}
