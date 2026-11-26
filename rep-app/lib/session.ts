import "server-only";

import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { accessExpiry, publishableKey, readSalesIdentity } from "./supabase";

const cookieName = "yello_rep_session";
const markerName = "yello_rep_session_seen";
const expiryNoticeSeconds = 7 * 24 * 60 * 60;

export function appOrigin() {
  const origin = process.env.YELLO_APP_ORIGIN ?? "http://127.0.0.1:3000";
  try {
    const url = new URL(origin);
    if (origin === url.origin && (url.protocol === "https:" ||
        (url.protocol === "http:" && ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)))) return url;
  } catch {
    return null;
  }
  return null;
}

export function isConfigured() {
  return Boolean(appOrigin() && publishableKey());
}

export function isSameOrigin(request: Request) {
  const url = appOrigin();
  return Boolean(url && request.headers.get("origin") === url.origin && request.headers.get("host") === url.host);
}

export async function sessionCredential() {
  return (await cookies()).get(cookieName)?.value;
}

export async function salesSession() {
  const store = await cookies();
  const token = store.get(cookieName)?.value;
  if (!token) {
    if (store.get(markerName)?.value === "1") return { kind: "expired" } as const;
    if (!isConfigured()) return { kind: "unavailable", canSignOut: false } as const;
    return { kind: "missing" } as const;
  }
  const expiry = accessExpiry(token) ?? 0;
  if (expiry <= Date.now()) return { kind: "expired" } as const;
  if (!isConfigured()) return { kind: "unavailable", canSignOut: true } as const;

  const identity = await readSalesIdentity(token);
  if (expiry <= Date.now()) return { kind: "expired" } as const;
  if (identity.kind === "unavailable") return { kind: "unavailable", canSignOut: true } as const;
  if (identity.kind !== "ok") return { kind: "expired" } as const;
  return { kind: "ok", token, ...identity.value } as const;
}

export function formRedirect(location: string) {
  return new NextResponse(null, { status: 303, headers: { Location: location } });
}

export function setSessionCookies(response: NextResponse, token: string, maxAge: number) {
  const options = {
    httpOnly: true,
    sameSite: "lax",
    secure: appOrigin()?.protocol === "https:",
    path: "/",
  } as const;
  response.cookies.set(cookieName, token, { ...options, maxAge });
  // This constant marker lets navigation show the expiry message after the browser drops the token.
  response.cookies.set(markerName, maxAge > 0 ? "1" : "", {
    ...options,
    maxAge: maxAge > 0 ? maxAge + expiryNoticeSeconds : 0,
  });
}
