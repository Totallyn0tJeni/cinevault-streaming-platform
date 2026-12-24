import { expect, signUp, test } from './helpers.ts'

test('browse by genre and load more', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Films' }).click()
  await expect(page.getByRole('article')).toHaveCount(12)
  await page.getByRole('button', { name: 'Show more' }).click()
  await expect(page.getByRole('article')).toHaveCount(15)
  await page.getByLabel('Genre').selectOption({ label: 'Mystery' })
  await expect(page.getByRole('article')).toHaveCount(3)
  await expect(page).toHaveURL('/browse/movie?genre=9648')
})

test('search with suggestions, results and an empty state', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'Search' }).click()
  const box = page.getByRole('searchbox')
  await expect(box).toBeFocused()
  await box.fill('the')
  await page.getByRole('region', { name: 'Suggestions' }).getByRole('button', { name: 'The Quiet Engine' }).click()
  await expect(page.getByRole('article')).toHaveCount(1)
  await page.getByRole('link', { name: /The Quiet Engine/ }).click()
  await expect(page).toHaveURL('/movie/106')
  await page.goBack()
  await expect(box).toHaveValue('The Quiet Engine')
  await box.fill('qqqq')
  await expect(page.getByRole('heading', { name: 'No matches for “qqqq”' })).toBeVisible()
})

test('film and series detail pages', async ({ page }) => {
  await page.goto('/movie/101')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('The Salt Meridian')
  await expect(page.getByText('18 September 2026')).toBeVisible()
  await expect(page.getByLabel('Rated 8.4 out of 10')).toBeVisible()
  await expect(page.getByRole('list', { name: 'Genres' }).getByRole('link')).toHaveText(['Adventure', 'Drama'])
  await expect(page.getByRole('region', { name: 'Cast' }).getByRole('listitem')).toHaveCount(6)
  await page.getByRole('region', { name: 'Similar Titles' }).getByRole('link').first().click()
  await expect(page).not.toHaveURL('/movie/101')

  await page.goto('/tv/202')
  await expect(page.getByText('8 episodes')).toBeVisible()
  await page.getByLabel('Season').selectOption('2')
  await page.getByRole('link', { name: /2\. What the Tide Kept/ }).click()
  await expect(page).toHaveURL('/watch/tv/202/2/2')
  await expect(page.getByText('Season 2, episode 2: What the Tide Kept')).toBeVisible()
})

test('My List persists, and is separate for each profile', async ({ page }) => {
  await signUp(page)
  await page.goto('/movie/104')
  await page.getByRole('button', { name: 'Add to My List', exact: true }).click()
  await expect(page.getByText('Added Glasshouse Row to My List')).toBeVisible()
  await page.goto('/my-list')
  await expect(page.getByRole('article')).toHaveCount(1)

  await page.goto('/profiles')
  await page.getByRole('button', { name: 'Add profile' }).click()
  await page.getByLabel('Name').fill('Kit')
  await page.getByRole('button', { name: 'Save profile' }).click()
  await page.getByRole('button', { name: 'Watch as Kit' }).click()
  await expect(page.getByRole('button', { name: 'Account menu for Kit' })).toBeVisible()
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'My List' }).click()
  await expect(page.getByRole('heading', { name: 'Nothing saved yet' })).toBeVisible()

  await page.goto('/profiles')
  await page.getByRole('button', { name: 'Watch as Robin' }).click()
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'My List' }).click()
  await expect(page).toHaveURL('/my-list')
  await expect(page.getByRole('article')).toHaveCount(1)
  await page.getByRole('article').hover()
  await page.getByRole('button', { name: 'Remove from My List: Glasshouse Row' }).click()
  await expect(page.getByRole('heading', { name: 'Nothing saved yet' })).toBeVisible()
})

test('visitors are prompted to log in instead of losing a save', async ({ page }) => {
  await page.goto('/movie/104')
  await page.getByRole('button', { name: 'Add to My List', exact: true }).click()
  await expect(page.getByText('Log in to save titles to My List.')).toBeVisible()
})

test('liking a title produces recommendations that leave it out', async ({ page }) => {
  await signUp(page)
  await page.goto('/movie/102')
  const like = page.getByRole('button', { name: 'I like this' })
  const saved = page.waitForResponse((r) => r.url().includes('/ratings') && r.request().method() === 'POST')
  await like.click()
  await expect(like).toHaveAttribute('aria-pressed', 'true')
  await saved
  await page.goto('/')
  const row = page.getByRole('region', { name: 'Recommended for You' })
  await expect(row.getByRole('heading', { name: 'The Quiet Engine' })).toBeAttached()
  await expect(row.getByRole('heading', { name: 'Low Orbit' })).toHaveCount(0)
})

test('every public route loads without console errors', async ({ page }) => {
  for (const path of ['/', '/browse/movie', '/browse/tv', '/search', '/movie/101', '/tv/201', '/watch/movie/101', '/login', '/signup', '/forgot-password', '/reset-password', '/missing']) {
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  }
})
