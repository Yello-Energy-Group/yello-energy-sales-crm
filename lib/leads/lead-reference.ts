export const leadStagePrefixes = ["PL", "NL", "AL", "DEAL", "DC"] as const;

export type LeadStagePrefix = (typeof leadStagePrefixes)[number];

export const leadStageLabels: Record<LeadStagePrefix, string> = {
  PL: "Lead Received",
  NL: "Nurture / Follow-up",
  AL: "Approved Prospect",
  DEAL: "Sale",
  DC: "Cancelled / Unable to Install",
};

export function formatLeadReference(stage: LeadStagePrefix, sequence: number) {
  if (!Number.isInteger(sequence) || sequence < 1) {
    throw new Error("Lead sequence must be a positive whole number.");
  }

  return `${stage}-${String(sequence).padStart(6, "0")}`;
}
