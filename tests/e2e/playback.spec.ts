import type { Page } from '@playwright/test'
import { expect, signUp, test, videoTime } from './helpers.ts'

const paused = (page: Page) => page.getByTestId('video').evaluate((v: HTMLVideoElement) => v.paused)

async function watchUntil(page: Page, seconds: number) {
  await expect.poll(() => videoTime(page)).toBeGreaterThan(0.5)
  await page.getByRole('slider', { name: 'Seek' }).fill(String(seconds))
  await expect.poll(() => videoTime(page)).toBeGreaterThan(seconds + 0.5)
}

test('controls and keyboard shortcuts', async ({ page }) => {
  await page.goto('/watch/movie/101')
  await expect.poll(() => videoTime(page)).toBeGreaterThan(0)
  await page.keyboard.press('Space')
  await expect.poll(() => paused(page)).toBe(true)
  await expect(page.getByRole('button', { name: 'Play' })).toBeVisible()

  const before = await videoTime(page)
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await expect.poll(() => videoTime(page)).toBeCloseTo(before + 20, 0)
  await expect(page.getByTestId('clock')).toContainText('/ 1:30')
  await page.keyboard.press('m')
  await expect(page.getByRole('button', { name: 'Unmute' })).toBeVisible()
  await page.keyboard.press('f')
  await expect(page.getByRole('button', { name: 'Exit fullscreen' })).toBeVisible()
  await page.keyboard.press('f')
  await expect(page.getByRole('button', { name: 'Fullscreen', exact: true })).toBeVisible()
})

test('progress is saved, resumed, shown on the homepage and removable', async ({ page }) => {
  await signUp(page)
  await page.goto('/watch/movie/103')
  await watchUntil(page, 45)
  const saved = page.waitForResponse((r) => r.url().includes('/playback_progress') && r.request().method() === 'POST')
  await page.keyboard.press('Space')
  await saved

  // A full page load, so the position can only have come from the database.
  await page.goto('/')
  const row = page.getByRole('region', { name: 'Continue Watching' })
  const bar = row.getByRole('progressbar', { name: 'Watched Second Breakfast Club' })
  await expect(bar).toHaveAttribute('aria-valuenow', /^5\d$/)
  await row.getByRole('link', { name: /Second Breakfast Club/ }).click()
  await expect.poll(() => videoTime(page)).toBeGreaterThan(44)

  await page.goto('/')
  await row.getByRole('button', { name: 'Remove Second Breakfast Club from Continue Watching' }).click()
  await expect(row).toHaveCount(0)
  await expect(page.getByRole('region', { name: 'Recently Viewed' })).toBeAttached()
  await page.reload()
  await expect(page.getByRole('region', { name: 'Recently Viewed' })).toBeAttached()
  await expect(row).toHaveCount(0)
})

test('leaving the player saves the position without a pause', async ({ page }) => {
  await signUp(page)
  await page.goto('/watch/tv/201/1/3')
  await watchUntil(page, 30)
  await page.getByRole('link', { name: 'Back to details' }).click()
  await page.getByRole('link', { name: 'Resume' }).click()
  await expect(page).toHaveURL('/watch/tv/201/1/3')
  await expect.poll(() => videoTime(page)).toBeGreaterThan(29)
})

test('finishing an episode offers the next one', async ({ page }) => {
  await page.goto('/watch/tv/203/1/4')
  await expect.poll(() => videoTime(page)).toBeGreaterThan(0)
  await page.getByRole('slider', { name: 'Seek' }).fill('89')
  await page.getByRole('link', { name: 'Next episode' }).click()
  await expect(page).toHaveURL('/watch/tv/203/2/1')
})

test('insights reflect what was watched', async ({ page }) => {
  await signUp(page)
  await page.goto('/watch/movie/113')
  await expect.poll(() => videoTime(page)).toBeGreaterThan(2)
  const saved = page.waitForResponse((r) => r.url().includes('/watch_history') && r.request().method() === 'POST')
  await page.keyboard.press('Space')
  await saved
  await page.goto('/account/insights')
  await expect(page.getByText('watched across 1 title')).toBeVisible()
  await expect(page.getByRole('region', { name: 'Favourite genres' })).toContainText('Drama')
  await expect(page.getByRole('region', { name: 'Most watched' })).toContainText('Cold Harbour Lights')
  await expect(page.getByRole('region', { name: 'Viewing by week' }).getByRole('listitem')).toHaveCount(8)
})

test.describe('broken video', () => {
  test.use({ allowErrors: /Failed to load resource/ })
  test('shows an error with a way to retry', async ({ page }) => {
    await page.route('**/video.webm', (route) => route.abort())
    await page.goto('/watch/movie/101')
    await expect(page.getByRole('alert')).toContainText('The video could not be loaded')
    await page.unroute('**/video.webm')
    await page.getByRole('button', { name: 'Try again' }).click()
    await expect.poll(() => videoTime(page)).toBeGreaterThan(0)
  })
})
