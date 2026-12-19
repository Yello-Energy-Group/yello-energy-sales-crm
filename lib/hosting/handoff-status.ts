export type HandoffRow = { id: string; sale: string; revision: number; client: string; kind: string; binding?: string;
  outstanding: string[]; status: "ready" | "pending" | "received" | "returned" };

// A lost acknowledgement is ambiguous. Reopen the same scoped read once.
// Never replay a declaration or decision on behalf of the user.
export async function submitHandoff(row: HandoffRow, mode: "declare" | "approve" | "return",
  lead: string | null, client: string | null): Promise<HandoffRow> {
  if (mode !== "declare" && (!row.binding || row.status !== "pending")) throw Error();
  const send = (action: string, id: string | null) => fetch("/api/signed-intake", {
    method: "POST", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(20000),
    headers: { "Content-Type": "application/json" }, body: JSON.stringify({mode: action, id, lead, client,
      binding: action === "approve" || action === "return" ? row.binding : undefined})
  });
  const response = await send(mode, row.id).catch(() => null);
  if (response && !response.ok && response.status < 500) throw Error();
  const written = response?.ok ? await response.json().catch(() => null) : null;
  let rows = written;
  if (written === null) {
    const status = await send(mode === "declare" ? "review" : "queue", null);
    if (!status.ok) throw Error();
    rows = await status.json();
  }
  if (!Array.isArray(rows) || (written !== null && rows.length !== 1)) throw Error();
  const matches = rows.filter(item => item?.id === row.id);
  const saved = matches[0];
  if (matches.length !== 1 || saved.sale !== row.sale || saved.revision !== row.revision ||
      saved.client !== row.client || saved.kind !== row.kind || (mode !== "declare" && saved.binding !== row.binding) ||
      JSON.stringify(saved.outstanding) !== JSON.stringify(row.outstanding) ||
      (mode === "declare" ? !(row.outstanding.length ? ["pending", "returned", "received"] : ["received"]).includes(saved.status)
        : saved.status !== (mode === "approve" ? "received" : "returned"))) throw Error();
  return saved;
}
