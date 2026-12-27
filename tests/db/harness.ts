import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";

const MIGRATIONS = join(__dirname, "../../supabase/migrations");

/** The parts of Supabase that the migrations rely on. */
const SUPABASE_SHIM = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  create schema auth;
  grant usage on schema public to anon, authenticated, service_role;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable
    as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  -- Supabase opens new tables to both roles by default, so the migrations
  -- have to close them again.
  alter default privileges in schema public grant all on tables to anon, authenticated;
`;

export const ANA = "00000000-0000-4000-8000-00000000000a";
export const LEO = "00000000-0000-4000-8000-00000000000b";
export const STRANGER = "00000000-0000-4000-8000-00000000000c";
export const COUPLE = "00000000-0000-4000-8000-0000000000c1";
export const OTHER_COUPLE = "00000000-0000-4000-8000-0000000000c2";

export async function createDatabase() {
  const db = new PGlite();
  await db.exec(SUPABASE_SHIM);
  for (const file of readdirSync(MIGRATIONS).sort()) {
    await db.exec(readFileSync(join(MIGRATIONS, file), "utf8"));
  }
  await db.exec(`
    insert into auth.users values ('${ANA}'), ('${LEO}'), ('${STRANGER}');
    insert into profiles (id, display_name)
      values ('${ANA}', 'Ana'), ('${LEO}', 'Leo'), ('${STRANGER}', 'Stranger');
    insert into couples (id) values ('${COUPLE}'), ('${OTHER_COUPLE}');
    insert into couple_members (user_id, couple_id, slot) values
      ('${ANA}', '${COUPLE}', 1), ('${LEO}', '${COUPLE}', 2), ('${STRANGER}', '${OTHER_COUPLE}', 1);
  `);

  /** Runs one statement exactly as a signed-in person's request would. */
  async function as<T = Record<string, unknown>>(user: string | null, sql: string, params: unknown[] = []) {
    return db.transaction(async (tx) => {
      await tx.exec(`set local role ${user ? "authenticated" : "anon"}`);
      await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [user ?? ""]);
      return tx.query<T>(sql, params);
    });
  }

  /** Runs one statement as the background job does, with the secret key. */
  async function asJob<T = Record<string, unknown>>(sql: string, params: unknown[] = []) {
    return db.transaction(async (tx) => {
      await tx.exec("set local role service_role");
      return tx.query<T>(sql, params);
    });
  }

  return { db, as, asJob };
}
