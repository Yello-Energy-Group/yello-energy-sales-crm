import { formRedirect, isSameOrigin, sessionCredential, setSessionCookies } from "../../../../lib/session";
import { accessExpiry, revokeCurrentSession } from "../../../../lib/supabase";

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return new Response(null, { status: 403 });

  const token = await sessionCredential();
  const expiry = token ? accessExpiry(token) ?? 0 : 0;
  let location = "/?session=expired";
  if (token && expiry > Date.now()) {
    const result = await revokeCurrentSession(token);
    if (result === "confirmed") location = "/";
    if (result === "unavailable" && expiry > Date.now()) return formRedirect("/?session=sign-out-unavailable");
  }

  const response = formRedirect(location);
  setSessionCookies(response, "", 0);
  return response;
}
