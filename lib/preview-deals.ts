export type DealStage = "New Deal" | "Project Assessment" | "Prepare Proposal" | "Proposal Sent" | "Follow Up" | "Negotiation" | "Timeframe" | "No Response" | "Sale Won" | "Sale Lost";
export type AssessmentType = "Residential" | "New Build - Residential" | "SME - Commercial" | "Retail - Commercial";
export type Deal = {
  id: string; displayNumber?: string; createdAt?: string; wonAt?: string; closedAt?: string; updatedAt?: string; proposalPrices?: number[][]; client: string; rep: string; system: string; value: number; stage: DealStage; progress: number;
  next: string; due: string; proposal: string; signal: string; comms: number; priority: "hot" | "warm" | "steady";
  email: string; phone: string; address: string; location: string; lastConversation: string; assessmentType: AssessmentType; managerApproval?: boolean;
  leadId?: string; relatedDealId?: string; nmi?: string; gridProvider?: string; phaseType?: string; height?: string;
};
