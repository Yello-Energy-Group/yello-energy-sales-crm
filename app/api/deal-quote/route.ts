import { NextResponse } from "next/server";
import { pricingAdmission } from "@/lib/hosting/responses";
import type { DealQuoteRequest } from "@/lib/pricing/public-contracts";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const denial = await pricingAdmission(request);
  if (denial) return denial;
  const { calculateDealQuote, verifySalePrice, salePriceTerms } = await import("@/lib/pricing/pricing-service");
  try {
    const body = await request.json();
    if (body.action === "sale-price" || body.action === "manager-discount") {
      const headers = {"Cache-Control":"private, no-store"};
      if (body.action === "sale-price") return NextResponse.json(verifySalePrice(body.input),{headers});
      const { authoriseDiscount } = await import("@/lib/pricing/manager-grants");
      if (!process.env.YELLO_MANAGER_APPROVAL_KEY) return NextResponse.json({error:"Manager approval is not configured."},{status:403,headers});
      if (body.quote) {
        let result;
        calculateDealQuote(body.quote,(input,terms)=>{
          if (input.total!==body.input.total || input.dealId!==body.input.dealId || input.packageId!==body.input.packageId) throw new Error("Quote changed.");
          result=authoriseDiscount(input,terms,body.amount,body.name,body.key);
        });
        if (!result) throw new Error("A requested quote price is required.");
        return NextResponse.json(result,{headers});
      }
      return NextResponse.json(authoriseDiscount(body.input,salePriceTerms(body.input),body.amount,body.name,body.key),{headers});
    }
    return NextResponse.json(calculateDealQuote(body as DealQuoteRequest), { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to price this configuration";
    return NextResponse.json({ error: message }, { status: 400, headers: { "Cache-Control": "private, no-store" } });
  }
}
