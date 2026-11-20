import { cookies } from "next/headers";
import { pilotForm, pilotRedirect, pilotResponse } from "@/lib/leads/pilot/forms";
import { login, logout, pilotCookie, pilotRole, validToken } from "@/lib/leads/pilot/server";
import { unavailablePilotItem } from "@/lib/leads/pilot/values";

export async function POST(request: Request) {
  const input = await pilotForm(request);
  if (input instanceof Response) return input;
  const { config, form, role } = input;
  const cookieOptions = { httpOnly: true, sameSite: "strict" as const, secure: config.secure, path: "/" };
  const action = form.get("action");
  if (action !== "login" && action !== "logout") return pilotResponse(400);
  const jar = await cookies();
  const previous = jar.get(pilotCookie);
  if (previous || action === "logout") {
    jar.set(pilotCookie, "", { ...cookieOptions, maxAge: 0 });
    if (validToken(previous?.value)) await logout(config, previous.value);
  }
  if (action === "logout") return pilotRedirect({ ...input, item: undefined, run: undefined });
  const email = form.get("email")?.trim();
  const password = form.get("password");
  if (!email || email.length > 254 || !password || password.length > 1024) return pilotRedirect(input, "login");
  const result = await login(config, email, password);
  if (result.outcome !== "success") return pilotRedirect(input, result.outcome);
  try {
    const actualRole = await pilotRole(config, result.token);
    jar.set(pilotCookie, result.token, { ...cookieOptions, maxAge: result.maxAge });
    return pilotRedirect(actualRole === role ? input : {
      ...input, role: actualRole, item: input.item === unavailablePilotItem ? unavailablePilotItem : undefined, run: undefined,
    });
  } catch {
    await logout(config, result.token);
    return pilotRedirect(input, "forbidden");
  }
}
