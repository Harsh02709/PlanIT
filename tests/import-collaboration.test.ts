// PlanIT by Harsh Khatri (@Harsh02709)
// @vitest-environment jsdom
import { createElement } from 'react'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { seed } from '../src/demo'
import Collaboration from '../src/Collaboration'
import type { Context, Post } from '../src/model'

afterEach(cleanup)
vi.setConfig({ testTimeout: 20000 })
function setup() {
  const workspace = seed()
  const project = workspace.projects[0]
  const tasks = workspace.tasks.filter((t) => t.projectId === project.id)
  const savePost = vi.fn<(post: Post) => Promise<void>>().mockResolvedValue(undefined)
  const context: Context = {
    workspace: { ...workspace, posts: [] },
    project,
    tasks,
    me: workspace.people[0],
    canManage: true,
    demo: true,
    savePost,
    createTask: vi.fn(),
    createProject: vi.fn(),
    saveTasks: vi.fn(),
    notify: vi.fn(),
    openTask: vi.fn(),
    go: vi.fn(),
  }
  const page = render(createElement(Collaboration, context))
  const update = (...posts: Post[]) => {
    page.rerender(createElement(Collaboration, { ...context, workspace: { ...workspace, posts } }))
  }
  return { savePost, update, context }
}

it('scopes threads and replies to the current project', async () => {
  const { context, savePost, update } = setup()
  fireEvent.change(screen.getByLabelText('Start a discussion'), {
    target: { value: 'How is the prototype?' },
  })
  fireEvent.click(screen.getByText('Post update'))
  await waitFor(() => expect(context.notify).toHaveBeenCalled())
  const root = savePost.mock.calls[0][0]
  expect(root).toMatchObject({ by: context.me.id, parent: '', projectId: context.project.id })
  update(root, { ...root, id: 'outside', projectId: 'elsewhere', text: 'Other discussion' })
  expect(screen.queryByText('Other discussion')).toBeNull()
  fireEvent.click(screen.getByText('Reply'))
  fireEvent.change(screen.getByLabelText('Reply'), { target: { value: 'Ready for review' } })
  fireEvent.click(screen.getByText('Post reply'))
  await waitFor(() => expect(context.notify).toHaveBeenCalledTimes(2))
  const child = savePost.mock.calls[1][0]
  expect(child.parent).toBe(root.id)
  update(child, root)
  expect(screen.getByText('Ready for review')).toBeTruthy()
  fireEvent.click(screen.getByText('Activity'))
  expect(screen.getByText('Replied to a discussion')).toBeTruthy()
})

it('rejects insecure resources and keeps manual PR updates separate from task state', async () => {
  const { context, savePost, update } = setup()
  fireEvent.click(screen.getByText('Links'))
  const input = screen.getByLabelText('HTTPS link')
  fireEvent.change(input, { target: { value: 'http://example.test' } })
  fireEvent.change(screen.getByLabelText('Link title'), { target: { value: 'Check proposal' } })
  fireEvent.click(screen.getByText('Add link'))
  expect(screen.getByText(/Use an HTTPS link/)).toBeTruthy()
  expect(savePost).not.toHaveBeenCalled()
  fireEvent.change(input, { target: { value: 'https://github.com/example/checks/pull/42' } })
  fireEvent.change(screen.getByLabelText('Link a task'), { target: { value: context.tasks[0].id } })
  fireEvent.change(screen.getByLabelText('Manually reported PR state'), { target: { value: 'Open' } })
  fireEvent.click(screen.getByText('Add link'))
  await waitFor(() => expect(context.notify).toHaveBeenCalled())
  const root = savePost.mock.calls[0][0]
  expect(root).toMatchObject({ state: 'Open', taskId: context.tasks[0].id })
  update(root)
  expect(screen.getByText('example/checks · PR #42').closest('a')?.rel).toContain('noreferrer')
  fireEvent.click(screen.getByText('Reply or update PR state'))
  fireEvent.change(screen.getByLabelText('Manually reported PR state'), { target: { value: 'Merged' } })
  fireEvent.click(screen.getByText('Post reply'))
  await waitFor(() => expect(context.notify).toHaveBeenCalledTimes(2))
  const report = savePost.mock.calls[1][0]
  update(root, report)
  expect(screen.getByText(/Consider testing/)).toBeTruthy()
  expect(context.saveTasks).not.toHaveBeenCalled()
})
