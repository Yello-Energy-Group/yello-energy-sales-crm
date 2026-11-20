import { cookies } from "next/headers";
import { pilotForm, pilotRedirect } from "@/lib/leads/pilot/forms";
import { editPilotLead, PilotFailure, pilotCookie, pilotRole, validToken, type PilotEdit } from "@/lib/leads/pilot/server";
import { isPilotItem, isRevision, isUuid, isWriteStatus } from "@/lib/leads/pilot/values";

export async function POST(request: Request) {
  const input = await pilotForm(request);
  if (input instanceof Response) return input;
  const { config, role, item, run, form } = input;
  const revision = form.get("revision");
  const field = form.get("field");
  const value = form.get("value");
  if (!isPilotItem(item) || !isRevision(revision) || value === null) return pilotRedirect(input, "invalid");
  const token = (await cookies()).get(pilotCookie)?.value;
  if (!validToken(token)) return pilotRedirect(input, "session");
  try {
    const actualRole = await pilotRole(config, token);
    if (actualRole !== role || (role !== "management" && field !== "status")) return pilotRedirect(input, "forbidden");
    let edit: PilotEdit;
    if (field === "status" && (isWriteStatus(value) || (value === "" && role === "management"))) {
      edit = { field, value: value || null };
    } else if (field === "owner" && (value === "" || isUuid(value))) {
      edit = { field, value: value || null };
    } else if (field === "cost" && !run && (value === "" || /^\d+(?:\.\d+)?$/.test(value))) {
      edit = { field, value: value || null };
    } else {
      return pilotRedirect(input, "invalid");
    }
    const next = await editPilotLead(config, token, item, revision, edit, run);
    return pilotRedirect(input, "saved", next);
  } catch (error) {
    return pilotRedirect(input, error instanceof PilotFailure ? error.outcome : "unavailable");
  }
}
