// @vitest-environment node
import type { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { asUser, createDatabase } from '../backend/database'

const ALICE = '00000000-0000-4000-8000-00000000000a'
const BOB = '00000000-0000-4000-8000-00000000000b'
const CHILD_TABLES = {
  watchlists: '',
  watch_history: '',
  playback_progress: '',
  ratings: ', rating',
} as const
const TABLES = ['profiles', ...Object.keys(CHILD_TABLES)]

let db: PGlite
let aliceProfile: string
let bobProfile: string

const insertChild = (table: keyof typeof CHILD_TABLES, profile: string, tmdbId = 1) =>
  `insert into public.${table} (profile_id, tmdb_id, media_type${CHILD_TABLES[table]})
   values ('${profile}', ${tmdbId}, 'movie'${CHILD_TABLES[table] ? ', 1' : ''})`

beforeAll(async () => {
  db = await createDatabase()
  await db.query(`insert into auth.users (id, email) values ($1, 'alice@example.test'), ($2, 'bob@example.test')`, [ALICE, BOB])
  const addProfile = (user: string, name: string) =>
    asUser(db, user, async (tx) => {
      const { rows } = await tx.query<{ id: string }>('insert into public.profiles (name) values ($1) returning id', [name])
      return rows[0].id
    })
  aliceProfile = await addProfile(ALICE, 'Alice')
  bobProfile = await addProfile(BOB, 'Bob')
  for (const table of Object.keys(CHILD_TABLES) as (keyof typeof CHILD_TABLES)[]) {
    await asUser(db, ALICE, (tx) => tx.exec(insertChild(table, aliceProfile)))
  }
}, 60_000)

afterAll(() => db.close())

describe('row level security', () => {
  it('is enabled on every table in the public schema', async () => {
    const { rows } = await db.query<{ relname: string; relrowsecurity: boolean }>(
      `select relname, relrowsecurity from pg_class
       where relnamespace = 'public'::regnamespace and relkind = 'r' order by relname`,
    )
    expect(rows.map((r) => r.relname)).toEqual([...TABLES].sort())
    expect(rows.every((r) => r.relrowsecurity)).toBe(true)
  })

  it.each(TABLES)('%s: the owner reads their row, another account reads none', async (table) => {
    const column = table === 'profiles' ? 'id' : 'profile_id'
    const read = (user: string) =>
      asUser(db, user, (tx) => tx.query(`select * from public.${table} where ${column} = $1`, [aliceProfile]))
    expect((await read(ALICE)).rows).toHaveLength(1)
    expect((await read(BOB)).rows).toHaveLength(0)
  })

  it.each(TABLES)('%s: visitors who are not signed in are refused', async (table) => {
    await expect(asUser(db, null, (tx) => tx.query(`select * from public.${table}`))).rejects.toThrow(/permission denied/)
  })

  it.each(TABLES)('%s: another account cannot update or delete the row', async (table) => {
    const column = table === 'profiles' ? 'id' : 'profile_id'
    const where = `where ${column} = '${aliceProfile}'`
    const changed = await asUser(db, BOB, async (tx) => [
      (await tx.query(`update public.${table} set id = id ${where}`)).affectedRows,
      (await tx.query(`delete from public.${table} ${where}`)).affectedRows,
    ])
    expect(changed).toEqual([0, 0])
  })

  it.each(Object.keys(CHILD_TABLES) as (keyof typeof CHILD_TABLES)[])(
    '%s: another account cannot add rows to a profile it does not own',
    async (table) => {
      await expect(asUser(db, BOB, (tx) => tx.exec(insertChild(table, aliceProfile, 2)))).rejects.toThrow(
        /row-level security/,
      )
    },
  )

  it('stops an account creating a profile for, or giving one to, someone else', async () => {
    await expect(
      asUser(db, BOB, (tx) => tx.query(`insert into public.profiles (name, account_id) values ('Fake', $1)`, [ALICE])),
    ).rejects.toThrow(/row-level security/)
    await expect(
      asUser(db, BOB, (tx) => tx.query('update public.profiles set account_id = $1 where id = $2', [ALICE, bobProfile])),
    ).rejects.toThrow(/row-level security/)
  })
})

describe('constraints', () => {
  it('rejects a duplicate watchlist entry', async () => {
    await expect(asUser(db, ALICE, (tx) => tx.exec(insertChild('watchlists', aliceProfile)))).rejects.toThrow(/unique/)
  })

  it('keeps one progress row per film', async () => {
    await expect(asUser(db, ALICE, (tx) => tx.exec(insertChild('playback_progress', aliceProfile)))).rejects.toThrow(/unique/)
  })

  it('allows five profiles per account and no more', async () => {
    const add = (n: number) => asUser(db, BOB, (tx) => tx.query('insert into public.profiles (name) values ($1)', [`P${n}`]))
    for (const n of [2, 3, 4, 5]) await add(n)
    await expect(add(6)).rejects.toThrow(/at most 5 profiles/)
  })
})
