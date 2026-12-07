// Local synthetic test database only. Exercise the same SQL migrations as the app.
import { readFile, readdir } from "node:fs/promises";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { PGlite } = require(
  require.resolve("@electric-sql/pglite", {
    paths: [process.env.YELLO_QA_TOOLS || process.cwd()],
  }),
);
export const openDatabase = (path) => new PGlite(path);
export const actors = {
  a: "12000000-0001-4000-8000-000000000001",
  b: "12000000-0002-4000-8000-000000000002",
  director: "12000000-0003-4000-8000-000000000003",
  manager: "12000000-0004-4000-8000-000000000004",
};
export async function setupDatabase(db) {
  await db.exec(`create role anon; create role authenticated; create schema auth;
    create table auth.users(id uuid primary key);
    create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
    create function auth.jwt() returns jsonb language sql stable as $$select current_setting('qa.claims',true)::jsonb$$;
    create function auth.uid() returns uuid language sql stable as $$select (auth.jwt()->>'sub')::uuid$$;
    grant usage on schema auth to authenticated;`);
  const cluster = (
    await db.query(
      "select system_identifier::text as id from pg_control_system()",
    )
  ).rows[0].id;
  async function apply(file) {
    const sql = await readFile(
      new URL("../../supabase/" + file, import.meta.url),
      "utf8",
    );
    await db.exec(
      sql
        .replace("-- set local", "set local")
        .replace("7707768362984748398::bigint", cluster + "::bigint"),
    );
  }
  for (const file of (
    await readdir(new URL("../../supabase/migrations/", import.meta.url))
  ).sort())
    await apply("migrations/" + file);
  for (const [name, id] of Object.entries(actors)) {
    await db.query("insert into auth.users values ($1)", [id]);
    if (name !== "manager")
      await db.query(
        "insert into public.yello_rep_memberships values ($1,$2,true)",
        [
          id,
          name === "director"
            ? "Test Sales Director"
            : "Test Sales Rep " + name.toUpperCase(),
        ],
      );
    if (name === "director" || name === "manager")
      await db.query(
        "insert into yello_rep_private.allocator_grants values ($1,$2,$3)",
        [
          id,
          name === "director" ? "Test Sales Director" : "Test Allocator",
          name === "director",
        ],
      );
  }
  for (const [name, id] of [
    ["a", "PL-TEST-001"],
    ["b", "PL-TEST-002"],
  ])
    await db.query(
      "insert into public.yello_rep_leads values ($1,$2,$3,'Qualified','Review')",
      [id, actors[name], "Test Client " + name.toUpperCase()],
    );
  await db.exec(
    "insert into public.yello_rep_leads values ('PL-TEST-ALLOC-001',null,'Test Allocation Prospect','New Lead','Allocate')",
  );
  for (const file of [
    "price-approval-quotes.sql",
    "sales-records-and-documents.sql",
  ]) {
    await apply("fixtures/" + file);
    await apply("fixtures/" + file);
  }
}
export function asUser(db, claims, callback) {
  return db.transaction(async (tx) => {
    await tx.exec("set local role authenticated");
    await tx.query("select set_config('qa.claims',$1,true)", [
      JSON.stringify(claims),
    ]);
    return callback(tx);
  });
}
