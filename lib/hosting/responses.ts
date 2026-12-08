import "server-only";

import { NextResponse } from "next/server";
import { hostedReview } from "./profile";
import { currentAdmission, isReadMethod, requestToken, reviewConfig, sameHost, sameOrigin, verifyReview } from "./session";

export const privateHeaders = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "strict-origin",
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "frame-ancestors 'none'",
};

const messages = {
  inactive: { status: 401, error: "Sales CRM sign-in required." },
  excluded: { status: 403, error: "Sales CRM reviewer access denied." },
  unavailable: { status: 503, error: "Sales CRM review is temporarily unavailable." },
  origin: { status: 403, error: "Invalid Sales CRM request origin." },
};

export function reviewError(code: keyof typeof messages) {
  const { status, error } = messages[code];
  return NextResponse.json({ code, error }, { status, headers: privateHeaders });
}

export async function pricingAdmission(request: Request) {
  if (!hostedReview) return null;
  const config = reviewConfig();
  if (!config) return reviewError("unavailable");
  if (!sameHost(request.headers, config) || (!isReadMethod(request.method) && !sameOrigin(request.headers, config))) {
    return reviewError("origin");
  }
  const kind = currentAdmission(await verifyReview(config, requestToken(request.headers)));
  return kind === "admitted" ? null : reviewError(kind);
}
