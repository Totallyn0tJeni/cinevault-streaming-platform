import { readFile } from 'node:fs/promises'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { artwork, tmdb } from './catalogue.ts'
import { createDatabase } from './database.ts'
import { BACKEND_PORT, localEnv } from './env.ts'
import { createSupabaseApi } from './supabase.ts'

const supabase = createSupabaseApi(await createDatabase())
const video = await readFile(new URL('../fixtures/sample.webm', import.meta.url))

function sendVideo(request: IncomingMessage, response: ServerResponse) {
  const range = /bytes=(\d+)-(\d*)/.exec(request.headers.range ?? '')
  const start = range ? Number(range[1]) : 0
  const end = range?.[2] ? Number(range[2]) : video.length - 1
  response.writeHead(range ? 206 : 200, {
    'Content-Type': 'video/webm',
    'Accept-Ranges': 'bytes',
    'Content-Length': end - start + 1,
    ...(range && { 'Content-Range': `bytes ${start}-${end}/${video.length}` }),
  })
  response.end(video.subarray(start, end + 1))
}

async function handle(request: IncomingMessage, response: ServerResponse) {
  const url = new URL(request.url ?? '/', `http://127.0.0.1:${BACKEND_PORT}`)
  response.setHeader('Access-Control-Allow-Origin', '*')
  if (request.method === 'OPTIONS') {
    response.writeHead(204, {
      'Access-Control-Allow-Headers': request.headers['access-control-request-headers'] ?? '*',
      'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE',
      'Access-Control-Max-Age': '600',
    })
    response.end()
    return
  }
  const json = (status: number, body?: unknown) => {
    response.writeHead(status, body === undefined ? {} : { 'Content-Type': 'application/json' })
    response.end(body === undefined ? undefined : JSON.stringify(body))
  }

  if (url.pathname === '/health') return json(200, { ok: true })
  if (url.pathname === '/video.webm') return sendVideo(request, response)
  if (url.pathname.startsWith('/images/')) {
    const svg = artwork(url.pathname)
    if (!svg) return json(404, {})
    response.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'max-age=3600' })
    response.end(svg)
    return
  }
  if (url.pathname.startsWith('/tmdb/')) {
    if (request.headers.authorization !== `Bearer ${localEnv.VITE_TMDB_READ_TOKEN}`) {
      return json(401, { status_message: 'Invalid API key' })
    }
    const result = tmdb(url)
    return json(result.status, result.body)
  }
  // Stands in for opening the email.
  if (url.pathname === '/inbox') return json(200, { link: supabase.recoveryLink(url.searchParams.get('email') ?? '') })

  const chunks: Buffer[] = []
  for await (const chunk of request) chunks.push(chunk as Buffer)
  const text = Buffer.concat(chunks).toString()
  const api = url.pathname.startsWith('/auth/v1') ? supabase.auth : url.pathname.startsWith('/rest/v1') ? supabase.rest : null
  if (!api) return json(404, {})
  const result = await api({
    method: request.method ?? 'GET',
    url,
    headers: request.headers as Record<string, string | undefined>,
    body: text ? JSON.parse(text) : undefined,
  })
  json(result.status, result.body)
}

createServer((request, response) => {
  handle(request, response).catch((error: unknown) => {
    console.error(error)
    if (!response.headersSent) response.writeHead(500)
    response.end()
  })
}).listen(BACKEND_PORT, '127.0.0.1', () => console.log(`Local backend ready on port ${BACKEND_PORT}`))
