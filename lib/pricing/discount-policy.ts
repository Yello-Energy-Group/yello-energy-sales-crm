import type { PriceInput, PriceResult } from "./sale-price";
export type ManagerGrant = PriceInput & {approvalId:string; approvedBy:string; amount:number; full:number; floor:number};

export function evaluatePrice(input:PriceInput, full:number, floor:number, grants:ManagerGrant[]):PriceResult {
  const { total, charged, included, dealId, packageId, productIds } = input;
  if (!dealId?.trim() || !packageId?.trim() || !Array.isArray(productIds) ||
      ![full,floor,total,charged,included].every(v=>Number.isSafeInteger(v) && v>=0) ||
      !floor || full<floor || total<=charged) return {allowed:false,message:"Verified pricing is required."};
  const sale = Math.max(0,full-(total-charged));
  const grant = grants.find(g=>g.dealId===dealId && g.packageId===packageId &&
    g.total===total && g.full===full && g.floor===floor && g.charged===charged && g.included===included &&
    JSON.stringify(g.productIds)===JSON.stringify(productIds) && g.approvedBy && g.approvalId &&
    Number.isSafeInteger(g.amount) && g.amount>0 && g.amount<=sale+included);
  const manager = grant?.amount ?? 0;
  if (total - charged - included + manager < floor)
    return {allowed:false,message:"Manager Discount approval is required for this price."};
  // Allocate the approved concession once, against the sale first and then included extras.
  return {allowed:true, message:grant ? "Manager Discount approved." : "Price verified.",
    saleDiscount:Math.max(0,sale-manager),extraDiscount:included-Math.max(0,manager-sale),
    managerDiscount:manager,approvalId:grant?.approvalId};
}
