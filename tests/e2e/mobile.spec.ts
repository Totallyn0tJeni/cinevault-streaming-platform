import { apiFor } from '../backend/client.ts'
import { expect, signUp, test, videoTime } from './helpers.ts'

test('the menu opens, navigates and closes', async ({ page }) => {
  await signUp(page)
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeHidden()
  await page.getByRole('button', { name: 'Open menu' }).tap()
  const menu = page.getByRole('navigation', { name: 'Mobile' })
  await menu.getByRole('link', { name: 'Series' }).tap()
  await expect(page).toHaveURL('/browse/tv')
  await expect(menu).toHaveCount(0)
})

test('no page scrolls sideways', async ({ page }) => {
  await signUp(page)
  // Wide values in every week, since an empty chart cannot overflow.
  const api = await apiFor(page)
  for (let week = 0; week < 8; week++) await api.addViewing(101 + week, 'movie', week * 7, 45_000 - week * 60)
  for (const path of ['/', '/browse/movie', '/search?q=the', '/movie/101', '/tv/202', '/my-list', '/settings', '/account/insights', '/profiles', '/missing']) {
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await page.waitForLoadState('networkidle')
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(overflow, `${path} is wider than the screen`).toBeLessThanOrEqual(0)
  }
})

test('the player works by touch', async ({ page }) => {
  await page.goto('/watch/movie/101')
  await expect.poll(() => videoTime(page)).toBeGreaterThan(0)
  await page.getByRole('button', { name: 'Pause' }).tap()
  await expect(page.getByRole('button', { name: 'Play' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Fullscreen' })).toBeInViewport()
})
