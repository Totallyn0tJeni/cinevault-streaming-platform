/** Captures the README screenshots. Start `npm run dev:local` first. */
import { randomUUID } from 'node:crypto'
import { chromium, devices, type Page } from '@playwright/test'
import { apiFor } from '../tests/backend/client.ts'

const APP = 'http://localhost:5173'
const OUT = 'docs/screenshots'
const FILM =
  'https://upload.wikimedia.org/wikipedia/commons/transcoded/f/f1/Sintel_movie_4K.webm/Sintel_movie_4K.webm.720p.vp9.webm'
const problems: string[] = []

const browser = await chromium.launch()
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
const page = await context.newPage()
const watch = (p: Page) => {
  p.on('console', (m) => ['error', 'warning'].includes(m.type()) && problems.push(`${p.url()}: ${m.text()}`))
  p.on('pageerror', (e) => problems.push(`${p.url()}: ${String(e)}`))
}
watch(page)

await page.goto(`${APP}/signup`)
await page.getByLabel('Email').fill(`robin-${randomUUID().slice(0, 4)}@example.test`)
await page.getByLabel('Password').fill(randomUUID())
await page.getByRole('button', { name: 'Create account' }).click()
await page.getByLabel('Name').fill('Robin')
await page.getByRole('button', { name: 'Save profile' }).click()
await page.getByRole('region', { name: 'Featured title' }).waitFor()

// Give the account eight weeks of viewing, through the same API the app uses.
const api = await apiFor(page)
const profile_id = api.profileId
await api.insert('profiles', { name: 'Kit', avatar: 'orbit' })
await api.insert('profiles', { name: 'Mina', avatar: 'moss' })
const viewing = [
  [202, 'tv', 1, 6200], [102, 'movie', 3, 5400], [106, 'movie', 8, 7100], [202, 'tv', 10, 9300], [201, 'tv', 16, 5200],
  [113, 'movie', 23, 6600], [106, 'movie', 24, 6900], [203, 'tv', 31, 3100], [113, 'movie', 37, 7400], [202, 'tv', 38, 6100],
  [102, 'movie', 45, 4900], [201, 'tv', 51, 5800],
] as const
for (const [id, mediaType, daysAgo, seconds] of viewing) await api.addViewing(id, mediaType, daysAgo, seconds)
const inProgress = [
  [102, 'movie', 0, 0, 3300], [202, 'tv', 1, 3, 900], [113, 'movie', 0, 0, 5100], [201, 'tv', 2, 1, 1900],
] as const
for (const [tmdb_id, media_type, season, episode, position_seconds] of inProgress) {
  await api.insert('playback_progress', { profile_id, tmdb_id, media_type, season, episode, position_seconds, duration_seconds: 6000 })
}
await api.insert('watchlists', { profile_id, tmdb_id: 104, media_type: 'movie' })

async function shoot(p: Page, path: string, name: string, before?: () => Promise<unknown>) {
  await p.goto(APP + path)
  await p.getByRole('heading', { level: 1 }).waitFor()
  await before?.()
  // A streaming video never goes idle.
  if (name !== 'player') await p.waitForLoadState('networkidle')
  await p.waitForTimeout(700)
  await p.screenshot({ path: `${OUT}/${name}.jpg`, type: 'jpeg', quality: 82 })
}

await shoot(page, '/', 'home')
await shoot(page, '/', 'home-rows', () => page.mouse.wheel(0, 760))
await shoot(page, '/tv/202', 'series')
await shoot(page, '/browse/movie', 'browse')
await shoot(page, '/search?q=the', 'search')
await shoot(page, '/account/insights', 'insights')
await shoot(page, '/profiles', 'profiles')
await shoot(page, '/settings', 'settings')

const mobile = await browser.newContext({ ...devices['Pixel 7'], storageState: await context.storageState() })
const phone = await mobile.newPage()
watch(phone)
await shoot(phone, '/', 'mobile-home')
await shoot(phone, '/tv/202', 'mobile-series')
await shoot(phone, '/account/insights', 'mobile-insights')
await shoot(phone, '/', 'mobile-menu', () => phone.getByRole('button', { name: 'Open menu' }).tap())

// Play the real sample film here rather than the short test clip.
await page.route('**/video.webm', (route) => route.fulfill({ status: 302, headers: { Location: FILM } }))
await shoot(page, '/watch/movie/101', 'player', async () => {
  await page.getByTestId('clock').filter({ hasNotText: '/ 0:00' }).waitFor()
  await page.getByRole('slider', { name: 'Seek' }).fill('130')
  await page.waitForFunction(() => (document.querySelector('video')?.currentTime ?? 0) > 131)
  await page.keyboard.press('Space')
  console.log(`Real film played: ${await page.getByTestId('clock').textContent()}`)
})
await browser.close()
console.log(problems.length ? `Console problems:\n${problems.join('\n')}` : 'No console errors or warnings.')
