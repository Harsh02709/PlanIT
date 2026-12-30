// PlanIT by Harsh Khatri (@Harsh02709)
import assert from 'node:assert/strict'
import { chromium } from '@playwright/test'

const base = new URL('https://harsh02709.github.io/PlanIT/')
const owner = new URL('#/live/admin', base)
owner.searchParams.set('release', process.env.GITHUB_SHA || 'check')
const mode = process.argv[2]

async function checkOwner(page) {
  const response = await page.goto(owner.href)
  assert.equal(response?.status(), 200)
  await page.getByRole('heading', { name: 'Site owner sign-in', exact: true }).waitFor()
  const google = page.getByRole('button', { name: 'Continue with Google', exact: true })
  await google.waitFor()
  assert.ok(await google.isEnabled())
  assert.equal(await page.getByRole('button', { name: /Continue with email|Create account/ }).count(), 0)
  assert.equal(await page.getByRole('heading', { name: 'Site overview' }).count(), 0)
  await page.getByRole('button', { name: 'Privacy', exact: true }).click()
  await page.getByRole('dialog', { name: 'Account privacy' }).waitFor()
  await page.keyboard.press('Escape')
  return google
}

async function checkGoogle(page) {
  const button = await checkOwner(page)
  // Stop at the first Google navigation. No credentials or signed-in profiles are used.
  const [config] = await Promise.all([
    page.waitForResponse((response) => {
      const url = new URL(response.url())
      return url.origin === 'https://identitytoolkit.googleapis.com' && url.pathname === '/v1/projects'
        && response.request().method() === 'GET'
    }),
    page.context().waitForEvent('request', (request) =>
      request.isNavigationRequest() && new URL(request.url()).origin === 'https://accounts.google.com',
    ),
    button.click(),
  ])
  assert.ok(config.ok(), 'Firebase project configuration unavailable')
  const { authorizedDomains } = await config.json()
  assert.ok(authorizedDomains.includes(base.hostname), 'Authorize the Pages domain in Firebase Authentication')
  assert.equal(await page.getByRole('alert').count(), 0)
}

const browser = await chromium.launch(
  process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
    ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH }
    : { channel: 'chrome' },
)
try {
  for (const width of mode === '--google' ? [390] : [1366, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 844 }, serviceWorkers: 'block' })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.name))
    if (mode === '--owner') await checkOwner(page)
    else if (mode === '--google') await checkGoogle(page)
    else {
      const response = await page.goto(base.href)
      assert.equal(response?.status(), 200)
      await page.getByRole('link', { name: 'Explore Demo' }).first().click()
      await page.getByText('Hello, Harsh').waitFor()
      await page.goto(new URL('#/demo/projects/p1/board', base).href)
      await page.reload()
      await page.locator('.board .task-card').first().waitFor()
      assert.equal(await page.locator('.board-col').count(), 4)
    }
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
    assert.deepEqual(errors, [])
    console.log('Published site check passed', mode || 'demo', width, 'px')
    await page.close()
  }
} finally {
  await browser.close()
}
