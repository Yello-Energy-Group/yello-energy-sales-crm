export type DealOutcome = "Won" | "Nurture" | "Lost";

export type StoredDealOutcome = {
  dealId: string;
  repName: string;
  dealStage: string;
  outcome: DealOutcome | null;
  updatedAt: string | null;
};

export const dealOutcomeStorageKey = (dealId: string) => `yeg-deal-outcome:${dealId}`;

export function dealOutcomeFromStage(stage: string): DealOutcome | null {
  if (stage === "Sale Won") return "Won";
  if (stage === "Timeframe") return "Nurture";
  if (stage === "Sale Lost") return "Lost";
  return null;
}
