export type CommissionPlanId = "australian" | "overseas" | "phillip" | "nonSales";

export type CommissionPlan = {
  id: CommissionPlanId;
  label: string;
  baseRate: number;
  targetRate: number;
};

export type ClosedDeal = {
  saleId: string;
  dealId: string;
  clientName: string;
  repName: string;
  systemType: string;
  plan: CommissionPlanId;
  submittedDate: string;
  soldPrice: number;
  nonCommissionableValue: number;
  targetMet: boolean;
  nextPayrun: string;
  status: "Estimated" | "Month-end hold" | "Management review" | "Finalised";
  commissionApprovalStatus: "Raw" | "Approved" | "Rejected";
  note?: string;
};

export type CommissionCalculation = ClosedDeal & {
  commissionableValue: number | null;
  appliedRate: number | null;
  estimatedCommission: number | null;
  payableCommission: number | null;
};

export type CommissionSalePriceInput = {
  signedSaleTotal: number;
  approvedSalePrice: number;
  repGpPrice: number;
  chargedAddOns: number;
  freeAddOns: number;
  evValue: number;
};

export type CommissionSalePriceCalculation = {
  actualSystemSalePrice: number;
  effectiveDealValue: number;
  gpShortfall: number;
  commissionSalePrice: number;
};

export type CommsApprovalStatus = "Review" | "Approved" | "Held" | "Cancelled";

export type CommsMonthCloseResult = {
  canMarkAccurate: boolean;
  approvedCount: number;
  unresolvedCount: number;
  blockers: string[];
};

export type SubmittedCommissionEstimate = {
  submittedCommissionBase: number;
  appliedRate: number;
  originalEstimatedCommission: number;
};

export const commissionPlans: Record<CommissionPlanId, CommissionPlan>;
export function calculateCommissionSalePrice(input: CommissionSalePriceInput): CommissionSalePriceCalculation;
export function calculateCommission(deal: ClosedDeal): CommissionCalculation;
export function calculateSubmittedCommissionEstimate(input: { plan: CommissionPlanId; submittedCommissionBase: number; targetMet: boolean }): SubmittedCommissionEstimate;
export function evaluateCommsMonthClose(input: { approvalStatuses: CommsApprovalStatus[]; managementBalanced: boolean }): CommsMonthCloseResult;
export function formatCommissionRate(rate: number): string;

