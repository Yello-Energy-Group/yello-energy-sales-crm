import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";

export async function checkSessionSql() {
  const { PGlite } = createRequire(import.meta.url)(process.env.QA_PGLITE);
  const db = new PGlite();
  const migration = await readFile(new URL("../../supabase/migrations/20261202090000_sales_prototype_session.sql", import.meta.url), "utf8");
  const confirmation = "set yello.sales_prototype_project_url = 'https://bbkgwqoigmznxirztkii.supabase.co'";
  const rpc = "public.yello_sales_prototype_session()";
  const value = async (sql) => (await db.query(sql)).rows[0]?.value;
  const absent = async () => assert.equal(await value(`select to_regprocedure('${rpc}') is null as value`), true);
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create role service_role;
      alter default privileges in schema public grant execute on functions to anon, service_role;
      create schema auth;
      create table auth.sessions(id uuid primary key,user_id uuid not null,not_after timestamptz);
      create function auth.jwt() returns jsonb language sql stable as
        'select nullif(current_setting(''request.jwt.claims'', true), '''')::jsonb';
      create function auth.uid() returns uuid language sql stable as
        'select (auth.jwt() ->> ''sub'')::uuid';
    `);
    await assert.rejects(db.exec(migration), /Verify the yello-crm-test project URL/);
    await db.exec("rollback");
    await absent();
    await db.exec(confirmation);
    await assert.rejects(db.exec(migration), /Database cluster does not match/);
    await db.exec("rollback");
    await absent();

    const localCluster = await value("select system_identifier::text as value from pg_catalog.pg_control_system()");
    assert.match(localCluster, /^\d+$/);
    assert.notEqual(localCluster, "7707768362984748398");
    await db.exec("create function public.check_default_grant() returns boolean language sql as 'select true'");
    assert.equal(await value("select has_function_privilege('service_role','public.check_default_grant()','EXECUTE') as value"), true);
    await db.exec(migration.replace("7707768362984748398", localCluster));
    assert.equal(await value(`select has_function_privilege('authenticated','${rpc}','EXECUTE') as value`), true);
    for (const role of ["anon", "service_role"]) {
      assert.equal(await value(`select has_function_privilege('${role}','${rpc}','EXECUTE') as value`), false);
      await db.exec(`set role ${role}`);
      await assert.rejects(db.query(`select ${rpc}`), /permission denied/);
      await db.exec("reset role");
    }

    const actor = "00000000-0000-4000-8000-000000000011";
    const other = "00000000-0000-4000-8000-000000000012";
    const session = "00000000-0000-4000-8000-000000000021";
    const otherSession = "00000000-0000-4000-8000-000000000022";
    const expires = Math.floor(Date.now() / 1000) + 60;
    await db.query("insert into auth.sessions values($1,$2,null),($3,$4,now()+interval '10 seconds')", [session, actor, otherSession, other]);
    const claims = async (sub, sid, exp) => {
      await db.query("select set_config('request.jwt.claims',$1,false)", [JSON.stringify({ sub, session_id: sid, exp })]);
      return value(`select ${rpc} as value`);
    };
    await db.exec("set role authenticated");
    await assert.rejects(db.query("select * from auth.sessions"), /permission denied/);
    assert.deepEqual(await claims(actor, session, expires), { actor, session_id: session, expires_at: expires, not_after: null });
    assert.equal((await claims(other, otherSession, expires)).actor, other);
    assert.equal(await claims(actor, otherSession, expires), null);
    assert.equal(await claims(actor, session, expires - 120), null);
    assert.equal(await claims(actor, "malformed", expires), null);
    assert.equal(await claims(actor, session, "malformed"), null);
    await db.exec("reset role");
    await db.query("update auth.sessions set not_after=now()-interval '1 second' where id=$1", [session]);
    await db.exec("set role authenticated");
    assert.equal(await claims(actor, session, expires), null);
    await db.exec("reset role");
    await db.query("delete from auth.sessions where id=$1", [otherSession]);
    await db.exec("set role authenticated");
    assert.equal(await claims(other, otherSession, expires), null);
    console.log("Isolated PostgreSQL guard, authenticated-only RPC, caller/session binding, expiry, cutoff and retirement passed.");
  } finally {
    await db.close();
  }
}
