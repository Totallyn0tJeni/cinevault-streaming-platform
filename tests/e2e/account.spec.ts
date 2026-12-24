import { BACKEND_PORT } from '../backend/env.ts'
import { expect, logIn, newAccount, signUp, test } from './helpers.ts'

test('sign up, stay signed in after a reload, log out and log back in', async ({ page }) => {
  const account = await signUp(page)
  await page.reload()
  await page.getByRole('button', { name: 'Account menu for Robin' }).click()
  await page.getByRole('button', { name: 'Log out' }).click()
  await page.getByRole('banner').getByRole('link', { name: 'Log in' }).click()
  await logIn(page, account)
  // The profile chosen on this device is remembered.
  await expect(page.getByRole('button', { name: 'Account menu for Robin' })).toBeVisible()
})

test.describe('refused logins', () => {
  test.use({ allowErrors: /status of 4\d\d/ })
  test('explains a wrong password', async ({ page }) => {
    await page.goto('/login')
    await logIn(page, newAccount())
    await expect(page.getByRole('alert')).toHaveText('Invalid login credentials')
  })
})

test('protected pages return to where the visitor was going', async ({ page }) => {
  await page.goto('/account/insights')
  await expect(page).toHaveURL('/login')
  await page.getByRole('link', { name: 'Create an account' }).click()
  const { email, password } = newAccount()
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByLabel('Name').fill('Sam')
  await page.getByRole('button', { name: 'Save profile' }).click()
  await expect(page).toHaveURL('/account/insights')
})

test('recover a forgotten password', async ({ page, request }) => {
  const account = await signUp(page)
  await page.goto('/settings')
  await page.getByRole('main').getByRole('button', { name: 'Log out' }).click()
  await page.goto('/forgot-password')
  await page.getByLabel('Email').fill(account.email)
  await page.getByRole('button', { name: 'Send reset link' }).click()
  await expect(page.getByText('a reset link is on its way')).toBeVisible()

  const inbox = await request.get(`http://127.0.0.1:${BACKEND_PORT}/inbox?email=${encodeURIComponent(account.email)}`)
  await page.goto(((await inbox.json()) as { link: string }).link)
  const changed = { ...account, password: newAccount().password }
  await page.getByLabel('New password').fill(changed.password)
  await page.getByRole('button', { name: 'Save new password' }).click()
  await expect(page.getByText('Your password has been changed')).toBeVisible()

  await page.goto('/settings')
  await page.getByRole('main').getByRole('button', { name: 'Log out' }).click()
  await expect(page.getByRole('region', { name: 'Featured title' })).toBeVisible()
  await page.goto('/login')
  await logIn(page, changed)
  await expect(page.getByRole('button', { name: 'Account menu for Robin' })).toBeVisible()
})

test('create, edit, switch and delete profiles', async ({ page }) => {
  await signUp(page)
  await page.goto('/profiles')
  await page.getByRole('button', { name: 'Add profile' }).click()
  await page.getByLabel('Name').fill('Kit')
  await page.getByRole('radio', { name: 'Rocket' }).check({ force: true })
  await page.getByRole('button', { name: 'Save profile' }).click()

  await page.getByRole('button', { name: 'Manage profiles' }).click()
  await page.getByRole('button', { name: 'Edit Kit' }).click()
  await expect(page.getByRole('radio', { name: 'Rocket' })).toBeChecked()
  await page.getByLabel('Name').fill('Kit Junior')
  await page.getByRole('button', { name: 'Save profile' }).click()
  await page.getByRole('button', { name: 'Done' }).click()
  await page.getByRole('button', { name: 'Watch as Kit Junior' }).click()
  await expect(page.getByRole('button', { name: 'Account menu for Kit Junior' })).toBeVisible()

  await page.goto('/profiles')
  await page.getByRole('button', { name: 'Manage profiles' }).click()
  await page.getByRole('button', { name: 'Edit Kit Junior' }).click()
  await page.getByRole('button', { name: 'Delete profile' }).click()
  await page.getByRole('button', { name: 'Delete Kit Junior' }).click()
  await expect(page.getByRole('button', { name: 'Edit Robin' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Edit Kit Junior' })).toHaveCount(0)
})
