import type { Page } from '@playwright/test'
import { localEnv } from './env.ts'

/** Calls the local REST API as whoever is signed in on the page. */
export async function apiFor(page: Page) {
  const token = await page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => k.endsWith('-auth-token'))!
    return (JSON.parse(localStorage.getItem(key)!) as { access_token: string }).access_token
  })
  const send = async (table: string, body?: object) => {
    const response = await fetch(`${localEnv.VITE_SUPABASE_URL}/rest/v1/${table}`, {
      method: body ? 'POST' : 'GET',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
    })
    if (!response.ok) throw new Error(`${table}: ${await response.text()}`)
    return response
  }
  const [profile] = (await (await send('profiles')).json()) as { id: string }[]
  const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString()
  return {
    insert: (table: string, row: object) => send(table, row),
    addViewing: (tmdb_id: number, media_type: 'movie' | 'tv', days: number, duration_seconds: number) =>
      send('watch_history', { profile_id: profile.id, tmdb_id, media_type, duration_seconds, watched_at: daysAgo(days) }),
    profileId: profile.id,
  }
}
