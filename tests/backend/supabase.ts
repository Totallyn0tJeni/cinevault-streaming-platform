import { createHmac, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto'
import type { PGlite } from '@electric-sql/pglite'
import { asUser } from './database.ts'

export interface ApiRequest {
  method: string
  url: URL
  headers: Record<string, string | undefined>
  body: unknown
}
export interface ApiResponse {
  status: number
  body?: unknown
}

const secret = randomBytes(32)
const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url')
const sign = (text: string) => createHmac('sha256', secret).update(text).digest('base64url')

function verify(token: string | undefined): string | null {
  const [header, payload, signature] = (token ?? '').replace(/^Bearer /, '').split('.')
  if (!signature || sign(`${header}.${payload}`) !== signature) return null
  const claims = JSON.parse(Buffer.from(payload, 'base64url').toString()) as { sub: string; exp: number }
  return claims.exp > Date.now() / 1000 ? claims.sub : null
}

const hash = (password: string, salt = randomBytes(8).toString('hex')) =>
  `${salt}:${scryptSync(password, salt, 32).toString('hex')}`
const matches = (password: string, stored: string) =>
  timingSafeEqual(Buffer.from(hash(password, stored.split(':')[0])), Buffer.from(stored))

/** The subset of Supabase Auth and PostgREST that CineVault calls. */
export function createSupabaseApi(db: PGlite) {
  const refreshTokens = new Map<string, string>()
  const recoveryLinks = new Map<string, string>()

  const publicUser = async (id: string) => {
    const { rows } = await db.query<{ email: string; created_at: Date }>(
      'select email, created_at from auth.users where id = $1',
      [id],
    )
    return {
      id,
      aud: 'authenticated',
      role: 'authenticated',
      email: rows[0].email,
      app_metadata: { provider: 'email' },
      user_metadata: {},
      created_at: rows[0].created_at,
    }
  }

  const session = async (id: string) => {
    const expires = Math.floor(Date.now() / 1000) + 3600
    const unsigned = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ sub: id, role: 'authenticated', aud: 'authenticated', exp: expires })}`
    const refresh = randomUUID()
    refreshTokens.set(refresh, id)
    return {
      access_token: `${unsigned}.${sign(unsigned)}`,
      token_type: 'bearer',
      expires_in: 3600,
      expires_at: expires,
      refresh_token: refresh,
      user: await publicUser(id),
    }
  }

  async function auth({ method, url, headers, body }: ApiRequest): Promise<ApiResponse> {
    const route = url.pathname.replace('/auth/v1', '')
    const input = (body ?? {}) as Record<string, string>
    const email = input.email?.toLowerCase()
    const find = async () =>
      (await db.query<{ id: string; password: string }>('select id, password from auth.users where email = $1', [email]))
        .rows[0]

    if (route === '/signup') {
      if (await find()) return { status: 422, body: { code: 'user_already_exists', msg: 'User already registered' } }
      const { rows } = await db.query<{ id: string }>(
        'insert into auth.users (email, password) values ($1, $2) returning id',
        [email, hash(input.password)],
      )
      return { status: 200, body: await session(rows[0].id) }
    }
    if (route === '/token' && url.searchParams.get('grant_type') === 'password') {
      const user = await find()
      if (!user || !matches(input.password, user.password)) {
        return { status: 400, body: { code: 'invalid_credentials', msg: 'Invalid login credentials' } }
      }
      return { status: 200, body: await session(user.id) }
    }
    if (route === '/token') {
      const id = refreshTokens.get(input.refresh_token)
      if (!id) return { status: 400, body: { code: 'refresh_token_not_found', msg: 'Invalid Refresh Token' } }
      return { status: 200, body: await session(id) }
    }
    if (route === '/recover') {
      const user = await find()
      if (user) {
        const s = await session(user.id)
        const hashParams = new URLSearchParams({
          access_token: s.access_token,
          refresh_token: s.refresh_token,
          expires_in: '3600',
          token_type: 'bearer',
          type: 'recovery',
        })
        recoveryLinks.set(email, `${url.searchParams.get('redirect_to')}#${hashParams}`)
      }
      return { status: 200, body: {} }
    }

    const id = verify(headers.authorization)
    if (!id) return { status: 401, body: { code: 'bad_jwt', msg: 'Invalid token' } }
    if (route === '/logout') return { status: 204 }
    if (route === '/user') {
      if (method === 'PUT' && input.password) {
        await db.query('update auth.users set password = $1 where id = $2', [hash(input.password), id])
      }
      return { status: 200, body: await publicUser(id) }
    }
    return { status: 404, body: { msg: 'Not found' } }
  }

  const name = (value: string) => {
    if (!/^[a-z_]+$/.test(value)) throw new Error(`Unexpected identifier: ${value}`)
    return `"${value}"`
  }

  async function rest({ method, url, headers, body }: ApiRequest): Promise<ApiResponse> {
    const table = `public.${name(url.pathname.replace('/rest/v1/', ''))}`
    const prefer = headers.prefer ?? ''
    const values: unknown[] = []
    const param = (value: unknown) => `$${values.push(value)}`

    const filters = [...url.searchParams]
      .filter(([, value]) => value.startsWith('eq.'))
      .map(([column, value]) => `${name(column)} = ${param(value.slice(3))}`)
    const buildWhere = () => (filters.length ? ` where ${filters.join(' and ')}` : '')

    let sql: string
    if (method === 'GET') {
      sql = `select * from ${table}${buildWhere()}`
      const order = url.searchParams.get('order')?.split('.')
      if (order) sql += ` order by ${name(order[0])} ${order[1] === 'desc' ? 'desc' : 'asc'}`
      const limit = Number(url.searchParams.get('limit'))
      if (limit) sql += ` limit ${limit}`
    } else if (method === 'POST') {
      const row = (Array.isArray(body) ? body[0] : body) as Record<string, unknown>
      const columns = Object.keys(row)
      sql = `insert into ${table} (${columns.map(name).join()}) values (${columns.map((c) => param(row[c])).join()})`
      if (prefer.includes('resolution=')) {
        const target = (url.searchParams.get('on_conflict') ?? 'id').split(',').map(name).join()
        sql += prefer.includes('ignore-duplicates')
          ? ` on conflict (${target}) do nothing`
          : ` on conflict (${target}) do update set ${columns.map((c) => `${name(c)} = excluded.${name(c)}`).join()}`
      }
    } else if (method === 'PATCH') {
      const row = body as Record<string, unknown>
      const set = Object.keys(row).map((c) => `${name(c)} = ${param(row[c])}`)
      sql = `update ${table} set ${set.join()}${buildWhere()}`
    } else {
      sql = `delete from ${table}${buildWhere()}`
    }
    const returning = method === 'GET' || prefer.includes('return=representation')
    if (method !== 'GET' && returning) sql += ' returning *'

    try {
      const { rows } = await asUser(db, verify(headers.authorization), (tx) => tx.query(sql, values))
      if (!returning) return { status: method === 'POST' ? 201 : 204 }
      if (!headers.accept?.includes('vnd.pgrst.object')) return { status: 200, body: rows }
      return rows.length === 1
        ? { status: 200, body: rows[0] }
        : { status: 406, body: { code: 'PGRST116', message: 'Expected a single row' } }
    } catch (error) {
      const { code = '', message = '' } = error as { code?: string; message?: string }
      return { status: code === '42501' ? 403 : 400, body: { code, message } }
    }
  }

  return { auth, rest, recoveryLink: (email: string) => recoveryLinks.get(email.toLowerCase()) ?? null }
}
