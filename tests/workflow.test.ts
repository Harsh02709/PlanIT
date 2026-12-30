// PlanIT by Harsh Khatri (@Harsh02709)
import { describe, expect, it } from 'vitest'
import { roleIds, seed } from '../src/demo'
import { limits, newTask, safeUrl, today, type Person, type Task } from '../src/model'
import {
  actions,
  applyLocal,
  blockedReason,
  isBlocked,
  isLate,
  manages,
  prepareChanges,
  roleIn,
  transition,
  type Action,
} from '../src/workflow'

function scenario() {
  let workspace = seed()
  const project = workspace.projects[0]
  const get = (id: string) => workspace.tasks.find((t) => t.id === id)!
  const person = (role: keyof typeof roleIds) => workspace.people.find((p) => p.id === roleIds[role])!
  const owner = person('Owner'),
    admin = person('Admin'),
    leader = person('Leader'),
    member = person('Member')
  const first = workspace.tasks.find(
    (t) => t.projectId === project.id && !t.assignee && t.review && t.status === 'To Do',
  )!
  const successor = workspace.tasks.find((t) => t.depends.includes(first.id))!
  function save(me: Person, draft: Task) {
    workspace = applyLocal(workspace, prepareChanges(workspace, me, [draft]))
    return get(draft.id)
  }
  function act(task: Task, me: Person, action: Action, note = '', link = '') {
    const draft = transition(task, action, me, manages(me, project), workspace.tasks, note, link)
    return save(me, draft)
  }
  return { current: () => workspace, project, owner, admin, leader, member, first, successor, get, save, act }
}

describe('demo workspace and project roles', () => {
  it('provides a resettable 80-task sample with an active review queue and a completed project', () => {
    const ws = seed()
    expect(ws.people).toHaveLength(12)
    expect(ws.projects).toHaveLength(4)
    expect(ws.tasks).toHaveLength(80)
    expect(new Set(ws.tasks.map((t) => t.id)).size).toBe(80)
    expect(ws.tasks.some(isLate)).toBe(true)
    expect(ws.tasks.some((t) => t.status === 'In Review' && !t.submissions.at(-1)?.decision)).toBe(true)
    expect(
      ws.projects.some((p) => ws.tasks.filter((t) => t.projectId === p.id).every((t) => t.status === 'Done')),
    ).toBe(true)
    ws.tasks[0].name = 'Local edit'
    expect(seed().tasks[0].name).not.toBe('Local edit')
  })

  it('keeps leader access scoped while admins and owners manage all workspace projects', () => {
    const { current, owner, admin, leader, member, project } = scenario()
    expect([owner, admin, leader, member].map((p) => roleIn(p, project))).toEqual([
      'Owner',
      'Admin',
      'Leader',
      'Member',
    ])
    const other = current().projects.find((p) => !p.leaders.includes(leader.id))!
    expect(roleIn(leader, other)).toBe('Member')
    for (const p of current().projects) expect(manages(owner, p) && manages(admin, p)).toBe(true)
    const draft = { ...newTask(other, leader, 'A1'), name: 'Proposed task' }
    expect(() => prepareChanges(current(), leader, [draft])).toThrow()
    expect(() => prepareChanges(current(), owner, [draft])).not.toThrow()
  })

  it('rejects assignment, schedule and approval policy edits by ordinary members', () => {
    const { save, first, leader, member } = scenario()
    const mine = save(leader, { ...first, assignee: member.id })
    for (const change of [
      { assignee: leader.id },
      { due: today(30) },
      { review: false },
      { priority: 'Low' as const },
      { archived: true },
    ]) {
      expect(() => save(member, { ...mine, ...change })).toThrow()
    }
    expect(() => save(leader, { ...mine, assignee: 'removed-user' })).toThrow()
    expect(() => save(leader, { ...mine, review: false })).toThrow()
  })

  it('denies writing outside a joined project or using a different project ID', () => {
    const { current, project, first, member, leader } = scenario()
    const ws = current()
    const removed = { ...project, people: project.people.filter((id) => id !== member.id) }
    const snapshot = { ...ws, projects: [removed] }
    expect(() => prepareChanges(snapshot, member, [first])).toThrow()
    expect(() => prepareChanges(ws, leader, [{ ...first, projectId: ws.projects[1].id }])).toThrow()
    const foreign = ws.tasks.find((t) => t.projectId !== first.projectId)!
    expect(() => prepareChanges(ws, leader, [{ ...first, depends: [foreign.id] }])).toThrow()
  })
})

describe('task lifecycle', () => {
  it('assigns, requests changes, resubmits and approves once, releasing the next task', () => {
    const { current, save, act, first, successor, member, leader, admin, get } = scenario()
    const assigned = save(leader, { ...first, assignee: member.id })
    expect(blockedReason(successor, current().tasks, current().people)).toContain(member.name)
    expect(() => act(successor, leader, 'Start')).toThrow(/blocker|waiting/)
    const running = act(assigned, member, 'Start')
    expect(() => act(running, member, 'Mark done')).toThrow()
    expect(() => act(running, member, 'Submit for review', ' ')).toThrow()
    const sent = act(running, member, 'Submit for review', 'First pass', 'https://example.org/v1')
    expect(sent.status).toBe('In Review')
    expect(isBlocked(successor, current().tasks)).toBe(true)
    expect(() => act(sent, member, 'Approve')).toThrow()
    expect(() => act(sent, leader, 'Request changes')).toThrow()
    const returned = act(sent, leader, 'Request changes', 'Please add a keyboard shortcut')
    expect(returned.status).toBe('In Progress')
    expect(returned.submissions[0]).toMatchObject({
      decision: 'Changes requested',
      reviewer: leader.id,
      reason: 'Please add a keyboard shortcut',
    })
    const revised = act(
      returned,
      member,
      'Submit for review',
      'Keyboard shortcut added',
      'https://example.org/v2',
    )
    expect(revised.submissions).toHaveLength(2)
    expect(revised.submissions[0]).toEqual(returned.submissions[0])
    const approved = act(revised, leader, 'Approve')
    expect(approved.status).toBe('Done')
    expect(approved.submissions[1]).toMatchObject({
      by: member.id,
      reviewer: leader.id,
      decision: 'Approved',
      link: 'https://example.org/v2',
    })
    expect(() => act(revised, admin, 'Approve')).toThrow()
    expect(() => act(approved, leader, 'Approve')).toThrow()
    expect(get(first.id).submissions.filter((s) => s.decision === 'Approved')).toHaveLength(1)
    expect(isBlocked(successor, current().tasks)).toBe(false)
    expect(act(successor, leader, 'Start').status).toBe('In Progress')
  })

  it('blocks self-approval by managers, including after reassignment', () => {
    const { first, act, leader, save, member } = scenario()
    const own = save(leader, { ...first, assignee: leader.id })
    const submitted = act(act(own, leader, 'Start'), leader, 'Submit for review', 'Ready')
    expect(actions(submitted, leader, true)).not.toContain('Approve')
    expect(actions({ ...submitted, assignee: member.id }, leader, true)).not.toContain('Approve')
    expect(() => act(submitted, leader, 'Approve')).toThrow()
  })

  it('lets an assignee complete unreviewed work after clearing a reported blocker', () => {
    const { save, act, leader, project, member } = scenario()
    const task = save(leader, {
      ...newTask(project, leader, 'SOLO-1'),
      name: 'Solo task',
      review: false,
      assignee: member.id,
    })
    const running = act(task, member, 'Start')
    const paused = save(member, { ...running, blocker: 'Waiting for documents' })
    expect(() => act(paused, member, 'Mark done')).toThrow()
    const clear = save(member, { ...paused, blocker: '' })
    expect(() => act(clear, leader, 'Mark done')).toThrow()
    expect(act(clear, member, 'Mark done')).toMatchObject({ status: 'Done', submissions: [] })
  })

  it('permits only HTTPS evidence without embedded credentials', () => {
    const { save, first, leader, member, act } = scenario()
    const task = act(save(leader, { ...first, assignee: member.id }), member, 'Start')
    for (const link of [
      'javascript:alert(1)',
      'http://example.org/',
      'https://user:pw@example.org/',
      '/relative',
      'data:text/plain,example',
    ]) {
      expect(safeUrl(link)).toBe(false)
      expect(() => act(task, member, 'Submit for review', 'Evidence', link)).toThrow()
    }
    expect(safeUrl('https://example.org/work?item=1')).toBe(true)
  })
})

describe('edit safety', () => {
  it('preserves the latest edit and refuses duplicate drafts or stale versions', () => {
    const { current, save, first, leader, owner, get } = scenario()
    const saved = save(leader, { ...first, name: 'New name' })
    expect(saved.version).toBe(first.version + 1)
    expect(() => save(owner, { ...first, name: 'Stale name' })).toThrow()
    expect(() => prepareChanges(current(), owner, [saved, saved])).toThrow()
    expect(get(first.id).name).toBe('New name')
  })
  it('rejects broken dependency chains and task cycles', () => {
    const { save, first, successor, owner } = scenario()
    expect(() => save(owner, { ...first, depends: [successor.id] })).toThrow(/circular/i)
    expect(() => save(owner, { ...first, depends: [first.id] })).toThrow()
    expect(() => save(owner, { ...first, depends: ['missing'] })).toThrow()
    expect(() => save(owner, { ...first, archived: true })).toThrow()
  })
  it('requires an active project, hides archived actions and allows task restoration', () => {
    const { save, project, current, owner } = scenario()
    const fresh = save(owner, { ...newTask(project, owner, 'A-42'), name: 'Temporary' })
    const archived = save(owner, { ...fresh, archived: true })
    expect(actions(archived, owner, true)).toEqual([])
    const restored = save(owner, { ...archived, archived: false })
    expect(restored.archived).toBe(false)
    expect(() =>
      prepareChanges({ ...current(), projects: [{ ...project, archived: true }] }, owner, [restored]),
    ).toThrow()
  })
  it('checks case-insensitive task codes and text limits before applying any edits', () => {
    const { current, project, first, owner } = scenario()
    const duplicate = { ...newTask(project, owner, first.code.toLowerCase()), name: 'Duplicate' }
    expect(() => prepareChanges(current(), owner, [duplicate])).toThrow()
    expect(() =>
      prepareChanges(current(), owner, [
        first,
        { ...duplicate, code: 'B1', description: 'x'.repeat(limits.description + 1) },
      ]),
    ).toThrow()
    expect(current().tasks).toHaveLength(80)
  })
})
describe('history integrity', () => {
  it('refuses fabricated comments, decisions, and workspace roles in local saves', () => {
    const { save, first, leader, member, act } = scenario()
    const task = save(leader, { ...first, assignee: member.id })
    expect(() => save({ ...member, role: 'Owner' }, { ...task, assignee: leader.id })).toThrow()
    expect(() => save(member, { ...task, comments: [] })).toThrow()
    const started = act(task, member, 'Start')
    const submitted = act(started, member, 'Submit for review', 'Ready')
    expect(() => save(leader, { ...submitted, status: 'Done' })).toThrow()
    expect(() => save(leader, { ...submitted, submissions: [] })).toThrow()
    const approved = act(submitted, leader, 'Approve')
    expect(() =>
      save(leader, { ...approved, submissions: [{ ...approved.submissions[0], note: 'Rewritten' }] }),
    ).toThrow()
  })
  it('seeds valid dates across every project', () => {
    expect(seed().tasks.every((t) => !t.start || !t.due || t.start <= t.due)).toBe(true)
  })
})
