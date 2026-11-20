import "server-only";
import { DatabaseSync } from "node:sqlite";
import type { ManagementLead } from "./server";

export function isLocalDemoId(value: unknown): value is string {
  return !!process.env.YELLO_LOCAL_DEMO_DB && typeof value === "string" && /^[0-9]{1,20}$/.test(value);
}

// The caller must first succeed at the hosted management-leads RPC for this session.
export function localDemoRows(item?: string): ManagementLead[] {
  const file = process.env.YELLO_LOCAL_DEMO_DB;
  if (!file) return [];
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    const select = "SELECT item_id, reference, source_status, sales_date, design_count + contract_count + battery_count AS docs FROM prospect";
    const rows = item === undefined ? db.prepare(select).all() : db.prepare(select + " WHERE item_id = ?").all(item);
    return rows.map(row => ({
      itemId: String(row.item_id), migrationRef: String(row.reference), sourceStatus: String(row.source_status),
      salesDate: row.sales_date === null ? null : String(row.sales_date), documentCount: Number(row.docs),
      billAmount: null, status: null, revision: "1", ownerId: null, ownerLabel: null, leadCost: null,
      localDemo: true,
    }));
  } finally {
    db.close();
  }
}
