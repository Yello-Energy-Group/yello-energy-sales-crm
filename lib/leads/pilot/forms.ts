import "server-only";
import { pilotConfig, privateHeaders } from "./server";
import { isPilotItem, isUuid, pilotPath, unavailablePilotItem } from "./values";

export function pilotResponse(status: number) {
  return new Response(null, { status, headers: privateHeaders });
}

export async function pilotForm(request: Request) {
  const config = pilotConfig();
  if (!config) return pilotResponse(404);
  if (request.headers.get("origin") !== config.appOrigin) return pilotResponse(403);
  if (request.headers.get("content-type")?.split(";", 1)[0] !== "application/x-www-form-urlencoded") return pilotResponse(400);
  const body = await request.text();
  if (body.length > 6_000) return pilotResponse(400);
  const form = new URLSearchParams(body);
  const fields = [...form.keys()];
  if (fields.length !== new Set(fields).size) return pilotResponse(400);
  const role = form.get("role");
  const item = form.get("item");
  const run = form.get("run");
  if ((role !== "management" && role !== "rep") || (item !== null && item !== unavailablePilotItem && !isPilotItem(item)) || (run !== null && !isUuid(run))) return pilotResponse(400);
  return { config, form, role, item: item ?? undefined, run: run ?? undefined } as const;
}

type PilotForm = Exclude<Awaited<ReturnType<typeof pilotForm>>, Response>;

export function pilotRedirect(input: PilotForm, notice?: string, revision?: string) {
  const headers = new Headers(privateHeaders);
  headers.set("Location", pilotPath(input.role, input.item, input.run, notice));
  if (revision) headers.set("X-Yello-Pilot-Revision", revision);
  return new Response(null, { status: 303, headers });
}
