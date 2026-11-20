import "server-only";
import { isLocalDemoId } from "./local-demo";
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
  const reader = request.body?.getReader();
  if (!reader) return pilotResponse(400);
  const buffer = new Uint8Array(6_000);
  let size = 0;
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      if (size + chunk.value.byteLength > buffer.length) {
        await reader.cancel();
        return pilotResponse(400);
      }
      buffer.set(chunk.value, size);
      size += chunk.value.byteLength;
    }
  } catch {
    return pilotResponse(400);
  } finally {
    reader.releaseLock();
  }
  const form = new URLSearchParams(new TextDecoder().decode(buffer.subarray(0, size)));
  const fields = [...form.keys()];
  if (fields.length !== new Set(fields).size) return pilotResponse(400);
  const role = form.get("role");
  const item = form.get("item");
  const run = form.get("run");
  const localLogin = role === "management" && run === null && form.get("action") === "login" && isLocalDemoId(item);
  if ((role !== "management" && role !== "rep") || (item !== null && item !== unavailablePilotItem && !isPilotItem(item) && !localLogin) || (run !== null && !isUuid(run))) return pilotResponse(400);
  return { config, form, role, item: item ?? undefined, run: run ?? undefined } as const;
}

type PilotForm = Exclude<Awaited<ReturnType<typeof pilotForm>>, Response>;

export function pilotRedirect(input: PilotForm, notice?: string, revision?: string) {
  const headers = new Headers(privateHeaders);
  headers.set("Location", pilotPath(input.role, input.item, input.run, notice));
  if (revision) headers.set("X-Yello-Pilot-Revision", revision);
  return new Response(null, { status: 303, headers });
}
