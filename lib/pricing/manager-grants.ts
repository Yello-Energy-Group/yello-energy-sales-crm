import "server-only";
import { appendFileSync, readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { hostedReview } from "../hosting/profile";
import type { PriceInput } from "./sale-price";
import { evaluatePrice, type ManagerGrant } from "./discount-policy";

const ledger = ".sales-manager-discounts.jsonl";
export function managerGrants(): ManagerGrant[] {
  if (hostedReview) return [];
  try {
    return readFileSync(ledger,"utf8").split("\n").filter(Boolean).map(row=>JSON.parse(row));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw new Error("Cannot verify manager discounts.");
  }
}

export function authoriseDiscount(input:PriceInput, terms:{full:number;floor:number}, amount:number, name:string, key:string) {
  if (hostedReview || !process.env.YELLO_MANAGER_APPROVAL_KEY || key!==process.env.YELLO_MANAGER_APPROVAL_KEY ||
      !name?.trim()) throw new Error("Manager authorisation is required.");
  const {dealId,packageId,total,charged,included,productIds} = input;
  const grant = {dealId,packageId,total,charged,included,productIds,...terms,amount,approvedBy:name.trim(),
    approvalId:randomUUID(),at:new Date().toISOString()};
  const assessment = evaluatePrice(input,terms.full,terms.floor,[grant]);
  if (!assessment.allowed || !assessment.approvalId) throw new Error("Check the discount amount against the requested price.");
  appendFileSync(ledger,JSON.stringify(grant)+"\n",{mode:0o600});
  return assessment;
}
