import "server-only";

import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { accessExpiry, publishableKey, readRepIdentity } from "./supabase";

const cookieName = "yello_rep_session";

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

export async function repSession() {
  if (!isConfigured()) return { kind: "unavailable" } as const;
  const token = await sessionCredential();
  if (!token) return { kind: "missing" } as const;
  if ((accessExpiry(token) ?? 0) <= Date.now()) return { kind: "expired" } as const;

  const identity = await readRepIdentity(token);
  if (identity.kind === "unavailable") return { kind: "unavailable" } as const;
  if (identity.kind !== "ok") return { kind: "expired" } as const;
  return { kind: "ok", token, name: identity.value } as const;
}

export function formRedirect(location: string) {
  return new NextResponse(null, { status: 303, headers: { Location: location } });
}

export function setSessionCookie(response: NextResponse, token: string, maxAge: number) {
  response.cookies.set(cookieName, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: appOrigin()?.protocol === "https:",
    path: "/",
    maxAge,
  });
}
