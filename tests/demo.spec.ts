// PlanIT by Harsh Khatri (@Harsh02709)
import { test, expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const dialog = (p: Page) => p.getByRole('dialog')
const board = (p: Page) => p.locator('.board')
async function createProject(page: Page, name: string, template?: string) {
  await button(page, 'Create new project').click()
  await page.getByLabel('Project name').fill(name)
  if (template) await page.getByLabel('Start from').selectOption({ label: template })
  await button(page, 'Create project').click()
  await expect(board(page)).toBeVisible()
  await expect(page.getByLabel('Current project')).toHaveValue(/^[0-9a-f-]{36}$/)
}

test('guest journey with role switch, approval and an unlocked successor', async ({ page }) => {
  const external: string[] = []
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('request', (r) => {
    if (!r.url().startsWith('http://127.0.0.1:4181/PlanIT/')) external.push(new URL(r.url()).hostname)
  })
  await page.goto('./')
  await page.getByRole('link', { name: 'Explore Demo' }).first().click()
  await expect(page.getByText('Hello, Harsh')).toBeVisible()
  for (const role of ['Admin', 'Member', 'Leader', 'Owner']) {
    await page.getByLabel('Demo role').selectOption(role)
    await expect(button(page, 'New task')).toHaveCount(role === 'Member' ? 0 : 1)
  }
  await button(page, 'Take the 90-second tour').click()
  await button(page, 'Assign as leader').click()
  await button(page, 'Edit').click()
  await page.getByLabel('Assignee').selectOption('priya')
  await button(page, 'Save changes').click()
  await button(page, 'Start as Priya').click()
  await button(page, 'Start').click()
  await button(page, 'Submit as Priya').click()
  await button(page, 'Submit for review').click()
  await page.getByLabel('Submission note').fill('Ready for the launch')
  await page.getByLabel('Evidence link').fill('https://example.org/banner')
  await button(page, 'Submit for review').click()
  await button(page, 'Review as leader').click()
  await button(page, 'Approve').click()
  await expect(dialog(page)).toHaveCount(0)
  await expect(page.getByRole('main').getByText(/is now ready to start/)).toBeVisible()
  await button(page, 'See next task').click()
  await expect(dialog(page)).toContainText('Publish the welcome banner')
  await page.reload()
  await expect(dialog(page)).toContainText('Publish the welcome banner')
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toHaveCount(0)
  await button(page, 'Settings').click()
  page.once('dialog', (d) => d.accept())
  await button(page, 'Reset demo').click()
  await expect(page.getByText('Hello, Harsh')).toBeVisible()
  await expect
    .poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('plan-it:demo:v1')!).tasks.length))
    .toBe(80)
  expect(external).toEqual([])
  expect(errors).toEqual([])
})

test('cancel then import the seven-task CSV at the repository subpath', async ({ page }) => {
  await page.goto('./#/demo')
  await createProject(page, 'Blank sample')
  await button(page, 'Import & Plan').click()
  for (const name of ['Sample', 'Blank']) {
    const file = await page.request.get('./Plan-IT-' + name + '.csv')
    expect(file.status()).toBe(200)
    expect(await file.text()).toBe(readFileSync('public/Plan-IT-' + name + '.csv', 'utf8'))
  }
  await button(page, 'Preview sample').click()
  await button(page, 'Cancel').click()
  await button(page, 'Blank sample').click()
  await expect(board(page).locator('.task-card')).toHaveCount(0)
  await button(page, 'Import & Plan').click()
  await page.getByLabel('Choose CSV file').setInputFiles('public/Plan-IT-Sample.csv')
  await button(page, 'Confirm import').click()
  await expect(page.getByText('Imported 7 tasks')).toBeVisible()
  await button(page, 'View board').click()
  await expect(board(page).locator('.task-card')).toHaveCount(7)
  await page.getByText('Connect frontend', { exact: true }).click()
  await expect(dialog(page)).toContainText('T03')
  await expect(dialog(page)).toContainText('T04')
  await page.keyboard.press('Escape')
  await button(page, 'List').click()
  await expect(page.locator('.task-list .task-row')).toHaveCount(7)
  await button(page, 'Reports').click()
  await expect(page.getByRole('heading', { name: 'Release readiness' })).toBeVisible()
})
test('quick add, keyboard lookup, comments, edit persistence, template and paste', async ({ page }) => {
  await page.goto('./#/demo/projects/p1/board')
  await button(page, 'New task').click()
  await page.getByLabel('Task name').fill('Publish style guide')
  await button(page, 'Create task').click()
  await page.keyboard.press('Control+k')
  await page.getByLabel('Search pages, projects and tasks').fill('Publish style guide')
  await dialog(page).getByText('Publish style guide', { exact: true }).click()
  await page.getByLabel('Comment', { exact: true }).fill('Please review @Priya')
  await button(page, 'Send').click()
  await expect(dialog(page)).toContainText('Please review @Priya')
  await page.reload()
  await expect(dialog(page)).toContainText('Please review @Priya')
  await page.keyboard.press('Escape')
  await createProject(page, 'Template project', 'Website')
  await expect(board(page).locator('.task-card').first()).toBeVisible()
  await button(page, 'Paste tasks').click()
  await page.getByLabel('One task per line').fill('Publish a guide\n\nCheck spelling')
  await button(page, 'Preview').click()
  await button(page, 'Confirm import').click()
  await expect(page.getByText('Imported 2 tasks')).toBeVisible()
})
test('mobile and tablet project pages fit in light and dark themes', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('./')
  for (const [width, colorScheme] of [
    [360, 'light'],
    [390, 'dark'],
    [768, 'dark'],
    [1366, 'light'],
  ] as const) {
    await page.setViewportSize({ width, height: 830 })
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    await page.goto('./#/demo')
    await expect(page.getByText('Hello, Harsh')).toBeVisible()
    if (width < 900) {
      await button(page, 'Open navigation').click()
      await button(page, 'Zero In').click()
    } else await button(page, 'Zero In').click()
    for (const route of [
      'board',
      'list',
      'calendar',
      'timeline',
      'dependencies',
      'backlog',
      'reports',
      'import',
      'discussion',
      'settings',
    ]) {
      await page.goto('./#/demo/projects/p1/' + route)
      await page.locator('.view').waitFor()
      await page.waitForTimeout(120)
      const diff = await page
        .locator('.content')
        .evaluate((main) =>
          Math.max(document.body.scrollWidth - innerWidth, main.scrollWidth - main.clientWidth),
        )
      expect(diff, route + ' at ' + width).toBeLessThanOrEqual(1)
      expect(await page.locator('html').getAttribute('data-theme')).toBe(colorScheme)
    }
  }
  expect(errors).toEqual([])
})
test('storage failure keeps edits usable without a live account', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new Error('disabled')
      },
    })
  })
  await page.goto('./#/demo')
  await expect(page.getByText(/Session only/)).toBeVisible()
  await button(page, 'New task').click()
  await page.getByLabel('Task name').fill('Session task')
  await button(page, 'Create task').click()
  await button(page, 'Zero In').click()
  await expect(board(page)).toContainText('Session task')
})

test('cached shell opens the demo, reports, and sample CSV offline', async ({ page, context }) => {
  await page.goto('./#/demo')
  await expect(page.getByText('Hello, Harsh')).toBeVisible()
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  const files = await page.evaluate(async () => {
    const urls: string[] = []
    for (const key of await caches.keys())
      for (const req of await (await caches.open(key)).keys()) urls.push(req.url)
    return urls
  })
  for (const asset of ['Plan-IT-Sample.csv', 'ridges.webp', 'ridges-night.webp']) {
    expect(files.some((url) => url.endsWith('/' + asset)), asset).toBe(true)
  }
  expect(
    files.every(
      (url) =>
        url.startsWith('http://127.0.0.1:4181/PlanIT/') &&
        !/(firebase|firestore|invite|auth-|live-)/i.test(url),
    ),
  ).toBe(true)
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByText(/Offline · Demo edits/)).toBeVisible()
  await button(page, 'Reports').click()
  await expect(page.getByRole('heading', { name: 'Release readiness' })).toBeVisible()
  await button(page, 'Import & Plan').click()
  await button(page, 'Preview sample').click()
  await expect(button(page, 'Confirm import')).toBeEnabled()
  await context.setOffline(false)
})
test('landing artwork follows theme selection, reloads and small screens', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await page.setViewportSize({ width: 360, height: 780 })
  await page.goto('./')
  const scene = () => page.locator('.mast').evaluate((el) => getComputedStyle(el, '::before').backgroundImage)
  await expect.poll(scene).toContain('/PlanIT/ridges.webp')
  await button(page, 'Dark theme').click()
  await expect.poll(scene).toContain('/PlanIT/ridges-night.webp')
  await page.reload()
  await expect(button(page, 'Light theme')).toBeVisible()
  await expect.poll(scene).toContain('/PlanIT/ridges-night.webp')
  await expect(page.getByRole('link', { name: 'Explore Demo' }).first()).toBeInViewport()
  expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(360)
  await button(page, 'Light theme').click()
  await expect.poll(scene).toContain('/PlanIT/ridges.webp')
})
test('project credit links to the creator and the copyright terms open on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 })
  await page.goto('./')
  await expect(page.getByRole('link', { name: '@Harsh02709' })).toHaveAttribute(
    'href',
    'https://github.com/Harsh02709',
  )
  await button(page, 'All rights reserved.').click()
  await expect(dialog(page)).toContainText(readFileSync('LICENSE', 'utf8').trim(), { useInnerText: true })
  expect(await dialog(page).evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toHaveCount(0)
})
test('live entry cannot silently enter the fictional workspace', async ({ page }) => {
  await page.route('**/*', (route) =>
    new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort(),
  )
  await page.goto('./#/live')
  await expect(page.getByText('Welcome to Plan-IT')).toBeVisible()
  await expect(button(page, 'Continue with Google').or(page.getByRole('alert'))).toBeVisible()
  await expect(page.getByText('Harsh Studios')).toHaveCount(0)
  await button(page, 'Back to Plan-IT').click()
  await page.getByRole('link', { name: 'Explore Demo' }).first().click()
  await expect(page.getByText('Hello, Harsh')).toBeVisible()
})
test('custom board order preserves real states across reloads and roles', async ({ page }) => {
  await page.goto('./#/demo/projects/p1/board')
  await button(page, 'Columns').click()
  await page.getByLabel('In Review column label').fill('Peer check')
  await button(page, 'Move In Review up').click()
  await button(page, 'Save columns').click()
  await expect(dialog(page)).toHaveCount(0)
  await page.reload()
  const column = page.locator('.board-col').nth(1)
  await expect(column).toContainText('Peer check')
  await expect(column).toContainText('In Review')
  await page.getByLabel('Demo role').selectOption('Member')
  await expect(button(page, 'Columns')).toHaveCount(0)
  await column.locator('.task-card').first().click()
  await expect(dialog(page)).toContainText('In Review')
  await expect(button(page, 'Approve')).toHaveCount(0)
})

test('a new task can target a different project and stays scoped to it', async ({ page }) => {
  await page.goto('./#/demo')
  await button(page, 'New task').click()
  await page.getByLabel('Task project').selectOption({ label: 'Summer Menu' })
  await page.getByLabel('Task name').fill('Check the chalkboard')
  await button(page, 'Create task').click()
  await button(page, 'Zero In').click()
  await expect(board(page)).not.toContainText('Check the chalkboard')
  await button(page, 'Summer Menu').click()
  await expect(board(page)).toContainText('Check the chalkboard')
})
