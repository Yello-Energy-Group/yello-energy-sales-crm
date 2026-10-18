export type ExtraTreatment = "Charged" | "Included";

export type ExtraCalculationInput = {
  quantity: number;
  unitSaleValue: number;
  treatment: ExtraTreatment;
  directCost?: number | null;
};

export type ExtraCalculationSummary = {
  chargedSaleValue: number;
  discountApplied: number;
  directCostTotal: number;
  missingDirectCostCount: number;
  commissionEligibleExtrasValue: 0;
};

export function calculateContractExtraSummary(extras: ExtraCalculationInput[]): ExtraCalculationSummary;

export type DealDiscountInput = {
  fullGpPrice: number | null;
  soldDealPrice: number;
  chargedExtrasValue: number;
  extrasNotChargedValue: number;
};

export type DealDiscountSummary = {
  soldPackagePrice: number;
  priceDiscount: number | null;
  extrasNotChargedValue: number;
  totalDiscountApplied: number | null;
};

export function calculateDealDiscount(input: DealDiscountInput): DealDiscountSummary;
