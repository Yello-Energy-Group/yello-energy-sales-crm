import { readRows, type workspaceSession } from "./sales-pages";
type Session = Awaited<ReturnType<typeof workspaceSession>>;
export type Deal = {
  lead_id: string;
  client: string;
  rep: string | null;
  stage: string;
  next_action: string;
  revision: number;
  editable: boolean;
};
export function deals(session: Session, id: string | null = null, page = 1) {
  return readRows<Deal>(
    session,
    "yello_sales_deals",
    { p_id: id, p_offset: (page - 1) * 25 },
    (row) =>
      typeof row.lead_id === "string" &&
      typeof row.client === "string" &&
      typeof row.stage === "string" &&
      typeof row.next_action === "string" &&
      Number.isInteger(row.revision) &&
      typeof row.editable === "boolean",
  );
}
export type Activity = {
  lead_id: string;
  client: string;
  author_name: string;
  kind: string;
  detail: string;
  created_at: string;
};
export function activity(session: Session, id: string | null, page = 1) {
  return readRows<Activity>(
    session,
    "yello_sales_activity",
    { p_id: id, p_offset: (page - 1) * 25 },
    (row) =>
      [
        "lead_id",
        "client",
        "author_name",
        "kind",
        "detail",
        "created_at",
      ].every((k) => typeof row[k] === "string"),
  );
}
