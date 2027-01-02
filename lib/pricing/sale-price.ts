import type { DealQuoteRequest } from "./public-contracts";
import { brandKey, inventoryBrand, type InventoryItem } from "../sale-inventory";
export type PriceInput = {
  dealId: string; packageId: string; total: number; charged: number; included: number;
  productIds: string[];
};
export type PriceResult = {
  allowed: boolean; message: string; saleDiscount?: number; extraDiscount?: number;
  managerDiscount?: number; approvalId?: string;
};
export type PriceBasis = {
  id: string; label: string; system: string; site?: string; full: number;
  panel?: string; watts?: number; inverter?: string; inverterBrand?: string;
  battery?: string; batteryInverter?: string; capacity?: number;
};
export const discountLabels = ["Sale Price Discount","Extras Discount","Manager Discount"];
export function moneyCents(value: string) {
  const text = value.trim().replace(/^\$/, "");
  return /^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(text)
    ? Math.round(Number(text.replaceAll(",", ""))*100) : NaN;
}
export type PriceField = {id:string; label:string; value:string};
export function signedPriceInput(dealId:string, packageId:string, productIds:string[], fields:PriceField[]):PriceInput {
  function amount(labels:string[], fallback:number) {
    const values = fields.filter(f => labels.includes(f.label));
    return values.length === 1 ? moneyCents(values[0].value) : values.length ? NaN : fallback;
  }
  return { dealId,packageId,productIds,total:amount(["Total Price"],NaN),
    charged:amount(["Total Extras","Charged Extras"],0),
    included:amount(["Extras Not Charged","Extras Included / Discount","Extras Discount","Extra Discount"],0) };
}
export function financeState(method:string, status:string|undefined, fields:PriceField[]) {
  const signed = (label:string)=>fields.find(f=>f.label===label)?.value.trim();
  const financed = method==="Finance" || signed("OFP Pay Mode")==="Finance";
  const effective = method==="Finance" ? status : signed("Finance Status");
  return {
    financed, effective,
    approved: !financed || effective==="Approved",
    pending: financed && ["Applied","Pending","Awaiting Finance Approval"].includes(effective??"")
  };
}
export function priceReviewFields(fields:PriceField[], check?:PriceResult) {
  const cleaned = fields.filter(f => ![...discountLabels,"Extra Discount","Discount Applied","Extras Included / Discount","Extras Not Charged"].includes(f.label));
  const discounts = [check?.saleDiscount,check?.extraDiscount,check?.managerDiscount];
  const start = cleaned.findIndex(f=>f.label==="Deposit");
  cleaned.splice(start < 0 ? cleaned.length : start,0,...discountLabels.map((label,i)=>({
    id:"price-discount-"+i,label,value:discounts[i] === undefined ? "Awaiting" :
      (discounts[i]!/100).toLocaleString("en-AU",{style:"currency",currency:"AUD"})
  })));
  return cleaned;
}
export async function checkSalePrice(input:PriceInput):Promise<PriceResult> {
  const res = await fetch("/api/deal-quote",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"sale-price",input})});
  if (!res.ok) throw new Error("Unable to verify pricing. Check the approved package and try again.");
  return res.json();
}

export function matchesProducts(basis:PriceBasis, products:InventoryItem[]) {
  const panels = products.filter(row=>row.category==="Panels");
  const batteries = products.filter(row=>row.category==="Batteries");
  const inverters = products.filter(row=>row.category.endsWith("Inverters"));
  const matchesInverter = (size:string, brand?:string) => inverters.some(item =>
    (!brand || brandKey(inventoryBrand(item))===brandKey(brand)) &&
    item.specification.replace(" kW \u00b7 ","-").replace(" Phase","P")===size.replaceAll(" ",""));
  if (basis.panel && (panels.length!==1 || brandKey(inventoryBrand(panels[0]))!==brandKey(basis.panel) ||
      parseFloat(panels[0].specification)!==basis.watts)) return false;
  if (basis.inverter && !matchesInverter(basis.inverter,basis.inverterBrand)) return false;
  if (basis.battery) {
    const brand = basis.battery.split(" ")[0];
    if (!batteries.length || !matchesInverter(basis.batteryInverter!,brand)) return false;
    if (!batteries.every(item => {
      if (brandKey(inventoryBrand(item))!==brandKey(brand)) return false;
      if (brand==="Pylontech") return item.product.endsWith(basis.capacity+" kWh + "+basis.batteryInverter!.replace(/\s*-\s*/," kW "));
      const model = basis.battery!.split(" ")[1];
      return model==="All-in-One" || item.product.includes(" "+model+"-");
    })) return false;
  }
  return Boolean(basis.panel)===Boolean(panels.length) && Boolean(basis.battery)===Boolean(batteries.length)
    && inverters.length===(basis.system==="PV + Battery"?2:1)
    && products.every(p=>["Panels","Batteries","Grid Inverters","Hybrid Inverters","Racking"].includes(p.category));
}

export const requestKey = "yeg-price-requests-v1";
export type DiscountRequest = {input:PriceInput; quote?:DealQuoteRequest; client:string; rep:string; label:string; at:string};
export function requestDiscount(request:DiscountRequest) {
  const rows:DiscountRequest[] = JSON.parse(localStorage.getItem(requestKey) || "[]");
  localStorage.setItem(requestKey,JSON.stringify([...rows.filter(r=>JSON.stringify(r.input)!==JSON.stringify(request.input)),request]));
}
