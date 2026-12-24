import { readdir, readFile } from 'node:fs/promises'
import { PGlite, type Transaction } from '@electric-sql/pglite'

const MIGRATIONS = new URL('../../supabase/migrations/', import.meta.url)

/**
 * The parts of a Supabase project the migrations rely on: the auth schema, the
 * API roles, and Supabase's open default grants. Keeping those grants matters:
 * it means only the policies stand between one account and another.
 */
const SUPABASE_BASE = `
  create role anon nologin;
  create role authenticated nologin;
  create schema auth;
  create table auth.users (
    id uuid primary key default gen_random_uuid(),
    email text unique not null,
    password text not null default '',
    created_at timestamptz not null default now()
  );
  create function auth.uid() returns uuid language sql stable as $$
    select (nullif(current_setting('request.jwt.claims', true), '')::json ->> 'sub')::uuid
  $$;
  grant usage on schema public, auth to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
`

/** Real Postgres, in process, with the project's real migrations applied. */
export async function createDatabase() {
  const db = new PGlite()
  await db.exec(SUPABASE_BASE)
  for (const file of (await readdir(MIGRATIONS)).filter((f) => f.endsWith('.sql')).sort()) {
    await db.exec(await readFile(new URL(file, MIGRATIONS), 'utf8'))
  }
  return db
}

/** Runs queries the way Supabase's API does: as an API role carrying the caller's id. */
export function asUser<T>(db: PGlite, userId: string | null, run: (tx: Transaction) => Promise<T>) {
  return db.transaction(async (tx) => {
    await tx.exec(`set local role ${userId ? 'authenticated' : 'anon'}`)
    await tx.query(`select set_config('request.jwt.claims', $1, true)`, [
      userId ? JSON.stringify({ sub: userId, role: 'authenticated' }) : '',
    ])
    return run(tx)
  })
}
