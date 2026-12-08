import { NextResponse } from "next/server";
import { pricingAdmission } from "@/lib/hosting/responses";
import type { DealQuoteRequest } from "@/lib/pricing/public-contracts";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const denial = await pricingAdmission(request);
  if (denial) return denial;
  const { calculateDealQuote } = await import("@/lib/pricing/pricing-service");
  try {
    const body = await request.json() as DealQuoteRequest;
    return NextResponse.json(calculateDealQuote(body), { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to price this configuration";
    return NextResponse.json({ error: message }, { status: 400, headers: { "Cache-Control": "private, no-store" } });
  }
}
