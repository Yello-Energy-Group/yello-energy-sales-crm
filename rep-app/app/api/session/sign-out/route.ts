import { formRedirect, isSameOrigin, sessionCredential, setSessionCookie } from "../../../../lib/session";
import { accessExpiry, revokeCurrentSession } from "../../../../lib/supabase";

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return new Response(null, { status: 403 });

  const token = await sessionCredential();
  const expiry = token ? accessExpiry(token) ?? 0 : 0;
  if (token && expiry > Date.now()) {
    if (await revokeCurrentSession(token)) {
      const response = formRedirect("/");
      setSessionCookie(response, "", 0);
      return response;
    }
    if (expiry > Date.now()) return formRedirect("/?session=sign-out-unavailable");
  }

  const response = formRedirect("/?session=expired");
  setSessionCookie(response, "", 0);
  return response;
}
