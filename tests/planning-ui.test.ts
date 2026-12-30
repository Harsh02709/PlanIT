// PlanIT by Harsh Khatri (@Harsh02709)
// @vitest-environment jsdom
import { createElement } from 'react'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, expect, it, vi } from 'vitest'
import { seed } from '../src/demo'
import type { Context } from '../src/model'
import Planning from '../src/planning'

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '')
  }
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open')
  }
  HTMLElement.prototype.scrollTo = () => {}
})
afterEach(cleanup)

function mount(
  page: 'timeline' | 'calendar' | 'reports' | 'backlog' | 'dependencies',
  overrides: Partial<Context> = {},
) {
  const workspace = seed()
  const project = workspace.projects[0]
  const props = {
    page,
    project,
    workspace,
    tasks: workspace.tasks.filter((t) => t.projectId === project.id),
    canManage: true,
    me: workspace.people[0],
    demo: true,
    notify: vi.fn(),
    createTask: vi.fn(),
    createProject: vi.fn(),
    openTask: vi.fn(),
    saveTasks: vi.fn().mockResolvedValue(undefined),
    go: vi.fn(),
    saveProject: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  }
  render(createElement(Planning, props))
  return props
}

it('navigates months and highlights today', { timeout: 15000 }, () => {
  mount('calendar')
  const label = screen.getByText(/^[A-Za-z]+ \d{4}$/).textContent!
  fireEvent.click(screen.getByText('Today'))
  fireEvent.click(screen.getByLabelText('Next month'))
  expect(screen.queryByText(label)).toBeNull()
  fireEvent.click(screen.getByLabelText('Previous month'))
  expect(screen.getByText(label)).toBeTruthy()
})

it('waits for confirmation before applying an assignee recommendation', async () => {
  const props = mount('timeline')
  fireEvent.change(screen.getByLabelText('Show timeline tasks'), { target: { value: 'unassigned' } })
  fireEvent.click(screen.getByText('Design onboarding screens'))
  expect(props.saveTasks).not.toHaveBeenCalled()
  fireEvent.click(screen.getByText(/^Assign to /))
  await waitFor(() =>
    expect(props.saveTasks).toHaveBeenCalledWith([
      expect.objectContaining({ id: props.tasks[0].id, assignee: expect.stringMatching(/.+/) }),
    ]),
  )
})

it('opens the selected dependency in the project', () => {
  const props = mount('dependencies')
  fireEvent.click(screen.getByRole('button', { pressed: false, name: /ZI-113 .*Ship onboarding flow/ }))
  fireEvent.click(screen.getByText('Open task'))
  expect(props.openTask).toHaveBeenCalledWith(props.tasks[12])
})

it('moves only unfinished work to the selected sprint', async () => {
  const props = mount('backlog')
  fireEvent.click(screen.getByText('Select unfinished'))
  fireEvent.click(screen.getByText(/^Move \d/))
  await waitFor(() =>
    expect(props.saveTasks).toHaveBeenCalledWith(
      props.tasks.filter((t) => !t.sprint && t.status !== 'Done').map((t) => ({ ...t, sprint: 'Sprint 1' })),
    ),
  )
})

it('saves sprint details with stable project identity', async () => {
  const props = mount('backlog')
  fireEvent.click(screen.getByText('New sprint'))
  fireEvent.change(screen.getByLabelText('Sprint name'), { target: { value: 'Launch' } })
  fireEvent.click(screen.getByText('Save sprint'))
  await waitFor(() =>
    expect(props.saveProject).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'p1', sprints: [expect.objectContaining({ name: 'Launch' })] }),
    ),
  )
})

it('hides build controls from members', () => {
  mount('reports', { canManage: false })
  expect(screen.queryByText('Record builds')).toBeNull()
})
