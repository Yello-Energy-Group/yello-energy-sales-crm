import { cookies } from "next/headers";
import { pilotForm, pilotRedirect, pilotResponse } from "@/lib/leads/pilot/forms";
import { login, logout, pilotCookie, pilotRole, validToken } from "@/lib/leads/pilot/server";

export async function POST(request: Request) {
  const input = await pilotForm(request);
  if (input instanceof Response) return input;
  const { config, form, role } = input;
  const cookieOptions = { httpOnly: true, sameSite: "strict" as const, secure: config.secure, path: "/" };
  const jar = await cookies();
  if (form.get("action") === "logout") {
    const token = jar.get(pilotCookie)?.value;
    if (validToken(token)) await logout(config, token);
    jar.set(pilotCookie, "", { ...cookieOptions, maxAge: 0 });
    return pilotRedirect({ ...input, item: undefined, run: undefined });
  }
  if (form.get("action") !== "login") return pilotResponse(400);
  const email = form.get("email")?.trim();
  const password = form.get("password");
  if (!email || email.length > 254 || !password || password.length > 1024) return pilotRedirect(input, "login");
  const result = await login(config, email, password);
  if (result.outcome !== "success") return pilotRedirect(input, result.outcome);
  try {
    const actualRole = await pilotRole(config, result.token);
    jar.set(pilotCookie, result.token, { ...cookieOptions, maxAge: result.maxAge });
    return pilotRedirect(actualRole === role ? input : { ...input, role: actualRole, item: undefined, run: undefined });
  } catch {
    await logout(config, result.token);
    return pilotRedirect(input, "forbidden");
  }
}
