// PlanIT by Harsh Khatri (@Harsh02709)
import assert from 'node:assert/strict'
import { chromium } from '@playwright/test'

const base = new URL('https://harsh02709.github.io/PlanIT/')
const browser = await chromium.launch(
  process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
    ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH }
    : { channel: 'chrome' },
)
try {
  for (const width of [1366, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 844 }, serviceWorkers: 'block' })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.name))
    const response = await page.goto(base.href)
    assert.equal(response?.status(), 200)
    await page.getByRole('link', { name: 'Explore Demo' }).first().click()
    await page.getByText('Hello, Harsh').waitFor()
    await page.goto(new URL('#/demo/projects/p1/board', base).href)
    await page.reload()
    await page.locator('.board .task-card').first().waitFor()
    assert.equal(await page.locator('.board-col').count(), 4)
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
    assert.deepEqual(errors, [])
    console.log('Published board and demo passed at', width, 'px')
    await page.close()
  }
} finally {
  await browser.close()
}
