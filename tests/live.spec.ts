// PlanIT by Harsh Khatri (@Harsh02709)
import { expect, test, type Page } from '@playwright/test'

const task = 'Design the splash page'
const dependent = 'Publish the splash page'
const project = 'Harbor'
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const card = (page: Page, name: string) => page.locator('.task-card').filter({ hasText: name })
const column = (page: Page, name: string) =>
  page.locator('.board-col').filter({
    has: page.getByText(name, { exact: true }),
  })

async function login(page: Page, who: string, url: string) {
  await page.route('**/*', (route) => {
    const dest = new URL(route.request().url())
    if (dest.hostname === '127.0.0.1' && ['5190', '9099', '8086'].includes(dest.port)) {
      return route.continue()
    }
    return route.abort()
  })
  await page.goto(url)
  await page.getByLabel('Test name').fill(who)
  await button(page, 'Sign in to emulator').click()
}

async function addTask(page: Page, name: string, member: string, prerequisite?: string) {
  await button(page, 'New task').click()
  const editor = page.getByRole('dialog')
  await editor.getByLabel('Task name').fill(name)
  await editor.getByLabel('Assignee').selectOption({ label: member })
  if (prerequisite) {
    await editor.getByText('More details and dependencies').click()
    await editor.getByRole('checkbox', { name: new RegExp(prerequisite) }).check()
  } else {
    await editor.getByLabel('Require approval before completion').check()
  }
  await button(page, 'Create task').click()
  await expect(editor).toBeHidden()
  await expect(card(page, name)).toBeVisible()
}

async function submit(page: Page, version: number) {
  await card(page, task).click()
  if (version === 2) await expect(page.getByText('Increase contrast')).toBeVisible()
  await button(page, 'Submit for review').click()
  await page.getByLabel('Submission note').fill('Page revision ' + version)
  await page.getByLabel('Evidence link').fill('https://example.org/design/' + version)
  await button(page, 'Submit for review').click()
  await expect(page.getByRole('dialog')).toBeHidden()
}

test('two signed-in teammates share a review cycle and unlock a dependent task', async ({
  page: owner,
  browser,
  baseURL,
}) => {
  const member = await browser.newPage({ serviceWorkers: 'block' })
  const errors: string[] = []
  for (const page of [owner, member]) {
    page.on('pageerror', (error) => errors.push(error.name))
    page.setDefaultTimeout(25_000)
  }
  const key = Date.now().toString(36)
  const designer = 'Nia ' + key
  try {
    await login(owner, 'Lee ' + key, baseURL + '#/live')
    await owner.getByLabel('Workspace name').fill('Lake Studio')
    await button(owner, 'Create workspace').click()
    await button(owner, 'Team').click()
    await button(owner, 'Create invite link').click()
    const invite = await owner.getByLabel('Invitation link').inputValue()
    expect(invite.startsWith(baseURL + '#/invite/')).toBe(true)
    await login(member, designer, invite)
    await button(member, 'Join workspace').click()
    await expect.poll(() => new URL(member.url()).hash === '#/live').toBe(true)
    await expect(owner.getByRole('heading', { name: designer })).toBeVisible()

    await button(owner, 'Create new project').click()
    await owner.getByLabel('Project name').fill(project)
    await button(owner, 'Create project').click()
    await button(member, project).click()
    await expect(member.locator('.board')).toBeVisible()
    await expect(button(member, 'New task')).toHaveCount(0)

    await addTask(owner, task, designer)
    await expect(card(member, task)).toBeVisible()
    await addTask(owner, dependent, designer, task)
    await expect(card(member, dependent)).toContainText('Waiting for')
    await card(member, task).click()
    await button(member, 'Start').click()
    await expect(column(owner, 'In Progress')).toContainText(task)
    await submit(member, 1)
    await expect(column(owner, 'In Review')).toContainText(task)
    await card(owner, task).click()
    await expect(owner.getByRole('link', { name: 'View evidence' })).toHaveAttribute(
      'href',
      'https://example.org/design/1',
    )
    await button(owner, 'Request changes').click()
    await owner.getByLabel('Reason').fill('Increase contrast')
    await button(owner, 'Request changes').click()
    await expect(card(member, task)).toContainText('Changes requested')

    await submit(member, 2)
    await expect(column(owner, 'In Review')).toContainText(task)
    await card(owner, task).click()
    await expect(owner.getByText('Page revision 2')).toBeVisible()
    const beforeApproval = Date.now()
    await button(owner, 'Approve').click()
    await expect(column(member, 'Done')).toContainText(task)
    console.log('Approval click to member seeing Done (ms)', Date.now() - beforeApproval)

    for (const page of [owner, member]) {
      await expect(column(page, 'Done')).toContainText(task)
      await expect(column(page, 'In Review').locator('.task-card')).toHaveCount(0)
      await expect(column(page, 'In Review').locator('.col-head small')).toHaveText('0')
      await expect(column(page, 'Done').locator('.col-head small')).toHaveText('1')
      await expect(card(page, dependent)).not.toContainText('Waiting for')
      await card(page, task).click()
      await page.reload()
      const detail = page.getByRole('dialog')
      await expect(detail.getByText(/^Approved · /)).toHaveCount(1)
      await expect(detail.getByText(/^Changes requested · /)).toHaveCount(1)
      await expect(detail.getByRole('link', { name: 'View evidence' })).toHaveCount(2)
      await button(page, 'Close').click()
    }
    await card(member, dependent).click()
    await button(member, 'Start').click()
    await expect(column(owner, 'In Progress')).toContainText(dependent)
    expect(errors).toEqual([])
  } finally {
    await member.close()
  }
})
