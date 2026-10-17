import { NextResponse } from "next/server";
import { getRepPricingOptions } from "@/lib/pricing/pricing-service";
import type { PricingPrerequisites } from "@/lib/pricing/public-contracts";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    const prerequisites = { dealId: params.get("dealId"), siteType: params.get("siteType"), systemType: params.get("systemType"), dwellingType: params.get("dwellingType"), phaseType: params.get("phaseType"), roofType: params.get("roofType"), height: params.get("height"), checksDone: params.get("checksDone") === "true", batteryBrand: params.get("batteryBrand") || undefined } as PricingPrerequisites;
    return NextResponse.json(getRepPricingOptions(prerequisites), { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to load options" }, { status: 400, headers: { "Cache-Control": "private, no-store" } });
  }
}
