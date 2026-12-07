// Test-only HTTP facade for Auth and the PostgREST operations used by these screens.
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { actors, asUser } from "./sales-database.mjs";

const functions = {
  yello_sales_training: ["p_offset"],
  yello_sales_deals: ["p_id","p_offset"],
  yello_sales_activity: ["p_id","p_offset"],
  yello_sales_commissions: ["p_offset"],
  yello_sales_dashboard: [],
  yello_save_sales_work: ["p_event","p_lead","p_action","p_kind","p_detail","p_expected","p_previous"],
  yello_sales_director_identity: [],
  yello_allocator_identity: [],
  yello_allocation_workspace: [],
  yello_assign_lead: [
    "p_lead_id",
    "p_expected_status",
    "p_rep_id",
    "p_handover_note",
    "p_contact_deadline",
  ],
  yello_rep_allocation_notices: ["p_lead_id"],
  yello_access_requests: ["p_id", "p_offset"],
  yello_request_sales_access: ["p_id", "p_section", "p_access", "p_reason"],
  yello_confirm_sales_access: ["p_id"],
  yello_price_quotes: ["p_id", "p_offset"],
  yello_submit_price_request: ["p_id", "p_cents", "p_reason", "p_evidence"],
  yello_decide_price_request: ["p_id", "p_decision", "p_note"],
  yello_completed_sales: ["p_id", "p_offset"],
  yello_sales_documents: ["p_lead", "p_scope", "p_offset"],
  yello_sales_document_content: ["p_id"],
};
const sets = new Set([
  "yello_sales_training",
  "yello_sales_deals","yello_sales_activity","yello_sales_commissions","yello_sales_dashboard",
  "yello_rep_allocation_notices",
  "yello_access_requests",
  "yello_price_quotes",
  "yello_sales_documents",
  "yello_sales_document_content",
  "yello_completed_sales",
]);
const jsonSets = new Set(["yello_access_requests", "yello_price_quotes"]);
export async function serveProvider(getDB) {
  const sessions = new Map();
  const server = createServer(async (req, res) => {
    const send = (status, data) => {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(
        JSON.stringify(data, (_k, v) =>
          typeof v === "bigint" ? Number(v) : v,
        ),
      );
    };
    try {
      const url = new URL(req.url, "http://127.0.0.1");
      const db = getDB();
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const json = chunks.length
        ? JSON.parse(Buffer.concat(chunks).toString())
        : {};
      if (req.headers.apikey !== "sb_publishable_sales_qa")
        return send(403, {});
      if (url.pathname === "/auth/v1/token") {
        const user = Object.keys(actors).find(
          (name) => json.email === name + "@example.invalid",
        );
        if (!user || json.password !== "synthetic local test")
          return send(400, { error_code: "invalid_credentials" });
        const claims = {
          sub: actors[user],
          session_id: randomUUID(),
          exp: Math.floor(Date.now() / 1000) + 3600,
          iss: "https://bbkgwqoigmznxirztkii.supabase.co/auth/v1",
        };
        const token =
          "qa." +
          Buffer.from(JSON.stringify(claims)).toString("base64url") +
          "." +
          randomUUID();
        sessions.set(token, claims);
        await db.query("insert into auth.sessions values ($1,$2,null)", [
          claims.session_id,
          claims.sub,
        ]);
        return send(200, { access_token: token });
      }
      const token = req.headers.authorization?.replace(/^Bearer /, ""),
        claims = sessions.get(token);
      if (!claims) return send(401, { code: "PGRST301" });
      if (url.pathname === "/auth/v1/logout") {
        await db.query("delete from auth.sessions where id=$1", [
          claims.session_id,
        ]);
        sessions.delete(token);
        res.writeHead(204);
        res.end();
        return;
      }
      const value = await asUser(db, claims, async (tx) => {
        if (url.pathname === "/rest/v1/yello_rep_memberships")
          return (
            await tx.query(
              "select display_name from public.yello_rep_memberships",
            )
          ).rows;
        if (url.pathname === "/rest/v1/yello_rep_leads") {
          const id = url.searchParams.get("lead_id")?.slice(3) ?? null;
          return (
            await tx.query(
              "select lead_id,client_display_name,lead_status,next_action from public.yello_rep_leads where $1::text is null or lead_id=$1 order by lead_id",
              [id],
            )
          ).rows;
        }
        const fn = url.pathname.split("/").pop();
        if (
          !url.pathname.startsWith("/rest/v1/rpc/") ||
          !Object.hasOwn(functions, fn)
        )
          throw Error("Unexpected test RPC");
        const args = functions[fn].map((key) => json[key] ?? null);
        const rows = (
          await tx.query(
            "select * from public." +
              fn +
              "(" +
              args.map((_, i) => "$" + (i + 1)).join(",") +
              ")",
            args,
          )
        ).rows;
        if (jsonSets.has(fn)) return rows.map((r) => r[fn]);
        return sets.has(fn) ? rows : rows[0][fn];
      });
      send(200, value);
    } catch (error) {
      if (!["22023", "42501"].includes(error.code))
        console.error(error.message);
      send(error.code === "42501" ? 403 : 400, {
        code: error.code ?? "QA_ERROR",
      });
    }
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return { server, origin: "http://127.0.0.1:" + server.address().port };
}
