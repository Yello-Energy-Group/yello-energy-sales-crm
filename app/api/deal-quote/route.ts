import { NextResponse } from "next/server";
import { calculateDealQuote } from "@/lib/pricing/pricing-service";
import type { DealQuoteRequest } from "@/lib/pricing/public-contracts";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = await request.json() as DealQuoteRequest;
    return NextResponse.json(calculateDealQuote(body), { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to price this configuration";
    return NextResponse.json({ error: message }, { status: 400, headers: { "Cache-Control": "private, no-store" } });
  }
}
