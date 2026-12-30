// PlanIT by Harsh Khatri (@Harsh02709)
import { expect, test, type Page } from '@playwright/test'

const emulator = 'http://127.0.0.1:9099'
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const enterEmail = (page: Page, value: string) => page.getByLabel('Email address').fill(value)
const password = (page: Page) => page.getByLabel('Password', { exact: true })

type Action = { email: string; requestType: string; oobLink: string }

async function action(page: Page, email: string, type: string) {
  const response = await page.request.get(emulator + '/emulator/v1/projects/demo-planit/oobCodes')
  const { oobCodes }: { oobCodes: Action[] } = await response.json()
  const match = oobCodes.findLast((item) => item.email === email && item.requestType === type)
  if (!match) throw new Error('The local Auth emulator did not issue the expected email.')
  const url = new URL(match.oobLink)
  expect(url.origin).toBe(emulator)
  return url
}

test.beforeEach(async ({ page }) => {
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url())
    return url.hostname === '127.0.0.1' && ['5190', '8086', '9099'].includes(url.port)
      ? route.continue()
      : route.abort()
  })
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('./#/live')
  await expect(button(page, 'Sign in to emulator')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('email accounts require verification before workspaces and can reset a password', async ({ page }) => {
  const email = 'verify-' + crypto.randomUUID() + '@example.test'
  const initial = crypto.randomUUID()
  const next = crypto.randomUUID()
  await button(page, 'Create account').click()
  await enterEmail(page, email)
  await password(page).fill(initial)
  await button(page, 'Create account').click()
  await expect(page.getByRole('heading', { name: 'Verify your email' })).toBeVisible()
  await expect(page.getByText('Verification email sent.')).toBeVisible()
  await button(page, 'I’ve verified my email').click()
  await expect(page.getByRole('alert')).toContainText('still unverified')
  await expect(page.getByLabel('Workspace name')).toHaveCount(0)
  await button(page, 'Resend verification email').click()
  await expect(page.getByText('Another verification email is on its way.')).toBeVisible()
  const verification = await action(page, email, 'VERIFY_EMAIL')
  const result = await page.request.get(verification.href, { maxRedirects: 0 })
  expect(result.status()).toBe(303)
  await button(page, 'I’ve verified my email').click()
  await expect(page.getByLabel('Workspace name')).toBeVisible()
  await expect(page.getByText('Super admin', { exact: true })).toHaveCount(0)
  await button(page, 'Sign out').click()
  await expect(page.getByRole('link', { name: 'Explore Demo' }).first()).toBeVisible()
  await page.goto('./#/live')
  await button(page, 'Continue with email').click()
  await enterEmail(page, email)
  await button(page, 'Forgot password?').click()
  await button(page, 'Send reset email').click()
  await expect(page.getByRole('status')).toContainText('password reset link')
  const link = await action(page, email, 'PASSWORD_RESET')
  link.searchParams.set('newPassword', next)
  const reset = await page.request.get(link.href, { maxRedirects: 0 })
  expect(reset.status()).toBe(303)
  await button(page, 'Back to sign in').click()
  await password(page).fill(next)
  await button(page, 'Sign in with password').click()
  await expect(page.getByLabel('Workspace name')).toBeVisible()
  await page.goto('./#/live/admin')
  await expect(page.getByRole('heading', { name: 'Access restricted' })).toBeVisible()
})

test('email link needs matching address, is single use, and is removed from the URL', async ({
  page,
  baseURL,
}) => {
  const email = 'link-' + crypto.randomUUID() + '@example.test'
  await button(page, 'Continue with email').click()
  await button(page, 'Email me a one-time link').click()
  await enterEmail(page, email)
  await button(page, 'Send sign-in link').click()
  await expect(page.getByRole('status')).toContainText('Check your inbox')
  const link = await action(page, email, 'EMAIL_SIGNIN')
  expect(link.searchParams.get('continueUrl') === baseURL).toBe(true)
  await page.goto(link.href)
  await expect(button(page, 'Finish signing in')).toBeVisible()
  expect(page.url() === baseURL + '#/live').toBe(true)
  await expect(page.getByLabel('Email address')).toHaveValue('')
  await enterEmail(page, 'different@example.test')
  await button(page, 'Finish signing in').click()
  await expect(page.getByRole('alert')).toBeVisible()
  await enterEmail(page, email)
  await button(page, 'Finish signing in').click()
  await expect(page.getByLabel('Workspace name')).toBeVisible()
  await button(page, 'Sign out').click()
  await expect(page.getByRole('link', { name: 'Explore Demo' }).first()).toBeVisible()
  await page.goto(link.href)
  await enterEmail(page, email)
  await button(page, 'Finish signing in').click()
  await expect(page.getByRole('alert')).toContainText('invalid or has already been used')
  await expect(page.getByLabel('Workspace name')).toHaveCount(0)
})
