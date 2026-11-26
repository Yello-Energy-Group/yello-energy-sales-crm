import { formRedirect, isSameOrigin, setSessionCookies } from "../../../../lib/session";
import { accessExpiry, passwordGrant, readSalesIdentity, revokeCurrentSession, salesLanding } from "../../../../lib/supabase";

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return new Response(null, { status: 403 });

  const form = await request.formData().catch(() => null);
  const email = form?.get("email");
  const password = form?.get("password");
  if (typeof email !== "string" || typeof password !== "string" ||
      !email.trim() || !password || email.length > 254 || password.length > 1_024) {
    return formRedirect("/?session=denied");
  }

  const grant = await passwordGrant(email.trim(), password);
  if (grant.kind !== "ok") return formRedirect(`/?session=${grant.kind}`);

  const identity = await readSalesIdentity(grant.value);
  if (identity.kind !== "ok") {
    await revokeCurrentSession(grant.value);
    return formRedirect(`/?session=${identity.kind}`);
  }

  const maxAge = Math.floor(((accessExpiry(grant.value) ?? 0) - Date.now()) / 1_000);
  if (maxAge <= 0) return formRedirect("/?session=expired");
  const response = formRedirect(salesLanding(identity.value.role));
  setSessionCookies(response, grant.value, maxAge);
  return response;
}
