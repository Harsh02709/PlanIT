// PlanIT by Harsh Khatri (@Harsh02709)
// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import ImportPlan from '../src/imports'
import { seed } from '../src/demo'
import type { Context } from '../src/model'

const sample = readFileSync('public/Plan-IT-Sample.csv', 'utf8')
const singleTask = sample.split('\n').slice(0, 2).join('\n')

function setup() {
  const workspace = seed()
  workspace.tasks = []
  const saveTasks = vi.fn<Context['saveTasks']>().mockResolvedValue(undefined)
  const context: Context = {
    workspace,
    me: workspace.people[0],
    project: workspace.projects[0],
    tasks: [],
    canManage: true,
    demo: true,
    openTask: vi.fn(),
    createTask: vi.fn(),
    go: vi.fn(),
    saveTasks,
    notify: vi.fn(),
    createProject: vi.fn(),
  }
  const view = render(createElement(ImportPlan, context))
  return { context, saveTasks, view }
}

afterEach(cleanup)
vi.setConfig({ testTimeout: 20000 })

function preview(csv: string) {
  fireEvent.click(screen.getByText('Paste CSV text instead'))
  fireEvent.change(screen.getByLabelText('Raw CSV including the header'), { target: { value: csv } })
  fireEvent.click(screen.getByText('Preview CSV'))
}

it('allows correcting unknown names and cancelling a preview without writing', () => {
  const { saveTasks } = setup()
  preview(singleTask.replace('Priya', 'NoMatch'))
  const confirm = screen.getByText('Confirm import') as HTMLButtonElement
  expect(confirm.disabled).toBe(true)
  expect(screen.getByText(/Unknown name/)).toBeTruthy()
  fireEvent.change(screen.getAllByLabelText('Assignee')[0], { target: { value: '' } })
  expect(confirm.disabled).toBe(false)
  fireEvent.click(screen.getByText('Cancel'))
  expect(screen.getByText('Drop your CSV here')).toBeTruthy()
  expect(saveTasks).not.toHaveBeenCalled()
})

it('rechecks membership before enabling submission', () => {
  const { context, view } = setup()
  preview(singleTask)
  const confirm = screen.getByText('Confirm import') as HTMLButtonElement
  expect(confirm.disabled).toBe(false)
  view.rerender(createElement(ImportPlan, { ...context, project: { ...context.project, people: [] } }))
  expect(confirm.disabled).toBe(true)
})

it('keeps drafts for a safe retry and guards a repeated click', async () => {
  const { saveTasks } = setup()
  saveTasks.mockRejectedValueOnce(Error('Network unavailable'))
  preview(sample)
  const confirm = screen.getByText('Confirm import')
  fireEvent.click(confirm)
  fireEvent.click(confirm)
  await waitFor(() => expect(screen.getByText(/Network unavailable/)).toBeTruthy())
  expect(saveTasks).toHaveBeenCalledTimes(1)
  fireEvent.click(confirm)
  await waitFor(() => expect(screen.getByText('Imported 7 tasks')).toBeTruthy())
  expect(saveTasks).toHaveBeenCalledTimes(2)
  const [first, second] = saveTasks.mock.calls
  expect(first[0].map((t) => t.id)).toEqual(second[0].map((t) => t.id))
})

it('bulk assigns and edits pasted lines in preview', async () => {
  const { saveTasks, context } = setup()
  fireEvent.click(screen.getByText('Create manually'))
  fireEvent.change(screen.getByLabelText('One task per line'), { target: { value: 'First\n\nSecond' } })
  fireEvent.click(screen.getByText('Preview'))
  fireEvent.change(screen.getByLabelText('Assign all'), { target: { value: context.me.id } })
  fireEvent.change(screen.getByLabelText('Set all priorities'), { target: { value: 'Critical' } })
  fireEvent.change(screen.getAllByLabelText('Task name')[1], { target: { value: 'Second draft' } })
  fireEvent.click(screen.getByText('Confirm import'))
  await waitFor(() => expect(screen.getByText('Imported 2 tasks')).toBeTruthy())
  const tasks = saveTasks.mock.calls[0][0]
  expect(tasks.map((t) => t.name)).toEqual(['First', 'Second draft'])
  expect(tasks.every((t) => t.assignee === context.me.id && t.priority === 'Critical')).toBe(true)
})
