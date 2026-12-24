import { randomUUID } from 'node:crypto'
import { expect, test as base, type Page } from '@playwright/test'

/** Every test fails if the page logs an error or throws, unless it opts out. */
export const test = base.extend<{ allowErrors: RegExp | null; consoleGuard: void }>({
  allowErrors: [null, { option: true }],
  consoleGuard: [
    async ({ page, allowErrors }, use) => {
      const problems: string[] = []
      page.on('console', (message) => message.type() === 'error' && problems.push(message.text()))
      page.on('pageerror', (error) => problems.push(String(error)))
      await use()
      expect(problems.filter((text) => !allowErrors?.test(text))).toEqual([])
    },
    { auto: true },
  ],
})
export { expect }

export interface Account {
  email: string
  password: string
}
/** Made fresh for each test, so tests can run side by side. */
export const newAccount = (): Account => ({ email: `${randomUUID()}@example.test`, password: randomUUID() })

export async function signUp(page: Page, account = newAccount(), name = 'Robin') {
  await page.goto('/signup')
  await page.getByLabel('Email').fill(account.email)
  await page.getByLabel('Password').fill(account.password)
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.getByRole('heading', { name: 'Create your first profile' })).toBeVisible()
  await page.getByLabel('Name').fill(name)
  await page.getByRole('button', { name: 'Save profile' }).click()
  await expect(page.getByRole('region', { name: 'Featured title' })).toBeVisible()
  return account
}

export async function logIn(page: Page, { email, password }: Account) {
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(password)
  await page.getByRole('button', { name: 'Log in' }).click()
}

export const videoTime = (page: Page) => page.getByTestId('video').evaluate((v: HTMLVideoElement) => v.currentTime)
