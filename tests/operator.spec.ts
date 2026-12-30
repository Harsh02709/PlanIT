// PlanIT by Harsh Khatri (@Harsh02709)
import { expect, test, type Page } from '@playwright/test'

const button = (p: Page, name: string) => p.getByRole('button', { name, exact: true })
const root = 'http://127.0.0.1:8086/v1/projects/demo-planit/databases/(default)/documents/'
const headers = { Authorization: 'Bearer owner' }
async function signIn(page: Page, base: string, name: string) {
  await page.route('**/*', (route) => {
    const u = new URL(route.request().url())
    return u.hostname === '127.0.0.1' && ['5190', '9099', '8086'].includes(u.port)
      ? route.continue()
      : route.abort()
  })
  await page.goto(base + '#/live/admin')
  await expect(page.getByRole('heading', { name: 'Site owner sign-in' })).toBeVisible()
  await expect(button(page, 'Continue with email')).toHaveCount(0)
  await expect(button(page, 'Create account')).toHaveCount(0)
  await page.getByLabel('Test name').fill(name)
  await button(page, 'Sign in to emulator').click()
  await expect(page.getByRole('heading', { name: 'Access restricted' })).toBeVisible()
}

test('one Google owner moderates users and workspaces without joining them', async ({
  page,
  browser,
  baseURL,
}) => {
  const team = await browser.newPage({ serviceWorkers: 'block' })
  const key = Date.now().toString(36)
  const site = 'site' + key
  const member = 'team' + key
  const workspace = 'Studio ' + key
  const base = baseURL!
  try {
    await signIn(page, base, site)
    await signIn(team, base, member)
    await team.getByRole('link', { name: 'Back to workspaces' }).click()
    await team.getByLabel('Workspace name').fill(workspace)
    await button(team, 'Create workspace').click()
    await expect(button(team, 'Create new project')).toBeVisible()
    // Simulate the owner's manual Firestore Console step on loopback only.
    const response = await page.request.get(root + 'platformUsers?pageSize=100', { headers })
    const accounts = (await response.json()).documents as {
      name: string
      fields: { email: { stringValue: string } }
    }[]
    const id = accounts
      .find((d) => d.fields.email.stringValue === site + '@example.test')!
      .name.split('/')
      .at(-1)
    expect(id).toBeTruthy()
    await page.getByText('Check my account').click()
    await expect(page.getByLabel('Your Firebase User UID')).toHaveValue(id!)
    const set = await page.request.patch(root + 'platform/owner', {
      headers,
      data: { fields: { uid: { stringValue: id } } },
    })
    expect(set.ok()).toBe(true)
    await button(page, 'Check again').click()
    await expect(page.getByRole('heading', { name: 'Site overview' })).toBeVisible()
    await page.reload()
    await expect(page.getByRole('heading', { name: 'Site overview' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Recent activity' })).toBeVisible()
    await expect(page.getByText('Created workspace', { exact: false }).first()).toBeVisible()
    await page.getByRole('button', { name: /Visited today/ }).click()
    await expect(page.locator('.op-record').filter({ hasText: member })).toBeVisible()
    await page.setViewportSize({ width: 375, height: 812 })
    for (const tab of ['Overview', 'Traffic', 'Activity', 'Users', 'Workspaces']) {
      await button(page, tab).click()
      await expect(page.locator('.operator').getByRole('heading').last()).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    }
    const target = page.locator('.op-record').filter({ hasText: workspace })
    await target.click()
    await page.getByText('Members', { exact: true }).click()
    await expect(page.getByRole('dialog').locator('.op-member').filter({ hasText: member })).toBeVisible()
    await button(page, 'Pause workspace').click()
    await button(page, 'Cancel').click()
    await button(page, 'Pause workspace').click()
    await button(page, 'Confirm').click()
    await expect(team.getByRole('heading', { name: 'Workspace paused' })).toBeVisible()
    await target.click()
    await button(page, 'Resume workspace').click()
    await button(page, 'Confirm').click()
    await expect(button(team, 'Create new project')).toBeVisible()
    await button(page, 'Users').click()
    await page.getByLabel('Filter results').fill(member)
    const userRow = page.locator('.op-record').filter({ hasText: member })
    await userRow.click()
    await button(page, 'Suspend user').click()
    await button(page, 'Confirm').click()
    await expect(team.getByRole('heading', { name: 'Account suspended' })).toBeVisible()
    await button(page, 'Suspended').click()
    await userRow.click()
    await button(page, 'Restore user').click()
    await button(page, 'Confirm').click()
    await expect(button(team, 'Create new project')).toBeVisible()
    await team.goto(base + '#/live/admin')
    await expect(team.getByRole('heading', { name: 'Access restricted' })).toBeVisible()
    await team.getByText('Check my account').click()
    await expect(team.getByLabel('Your Firebase User UID')).not.toHaveValue(id!)
    await expect(team.locator('body')).not.toContainText(site + '@example.test')
    await page.request.delete(root + 'platform/owner', { headers })
    await expect(page.getByRole('heading', { name: 'Access restricted' })).toBeVisible()
    await button(page, 'Check again').click()
    await expect(page.getByRole('heading', { name: 'Access restricted' })).toBeVisible()
  } finally {
    await page.request.delete(root + 'platform/owner', { headers })
    await team.close()
  }
})
