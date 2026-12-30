// PlanIT by Harsh Khatri (@Harsh02709)
import {
  type Person,
  type Task,
  type Project,
  type Workspace,
  waiting,
  safeUrl,
  limits,
  today,
} from './model'
import { cyclePath } from './planning/schedule'

export function admin(me: Person) {
  return me.role === 'Owner' || me.role === 'Admin'
}
export function manages(me: Person, p: Project) {
  return admin(me) || p.leaders.includes(me.id)
}
export function roleIn(me: Person, p: Project) {
  return admin(me) ? me.role : p.leaders.includes(me.id) ? 'Leader' : 'Member'
}
export const isLate = (t: Task) => !!t.due && t.due < today() && t.status !== 'Done'
export const isBlocked = (t: Task, all: Task[]) =>
  t.status !== 'Done' && (!!t.blocker || waiting(t, all).length > 0)
export function blockedReason(t: Task, all: Task[], people: Person[]) {
  return (
    t.blocker ||
    waiting(t, all)
      .map((id) => {
        const wait = all.find((v) => v.id === id)
        return wait
          ? 'Waiting for ' +
              wait.code +
              ' · ' +
              (people.find((p) => p.id === wait.assignee)?.name || 'Unassigned')
          : 'Missing prerequisite'
      })
      .join(', ')
  )
}
export function requireThat(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message)
}
export type Action =
  | 'Start'
  | 'Move to To Do'
  | 'Submit for review'
  | 'Mark done'
  | 'Approve'
  | 'Request changes'
  | 'Reopen'
  | 'Return to author'
export function actions(t: Task, me: Person, manager: boolean): Action[] {
  if (t.archived) return []
  const mine = t.assignee === me.id
  switch (t.status) {
    case 'To Do':
      return manager || mine ? ['Start'] : []
    case 'In Progress':
      return [
        ...(mine ? [t.review ? ('Submit for review' as const) : ('Mark done' as const)] : []),
        ...(mine || manager ? ['Move to To Do' as const] : []),
      ]
    case 'In Review':
      return manager && !mine && t.submissions.at(-1)?.by !== me.id
        ? ['Approve', 'Request changes', 'Return to author']
        : []
    case 'Done':
      return manager ? ['Reopen'] : []
  }
}
export function transition(
  task: Task,
  action: Action,
  me: Person,
  manager: boolean,
  tasks: Task[],
  note = '',
  link = '',
): Task {
  const t = { ...task },
    at = Date.now()
  requireThat(actions(t, me, manager).includes(action), 'Your current role cannot do that.')
  if (!['Move to To Do', 'Reopen', 'Request changes', 'Return to author'].includes(action)) {
    requireThat(!isBlocked(t, tasks), 'Resolve the blocker or complete the waiting tasks first.')
  }
  switch (action) {
    case 'Start':
      t.status = 'In Progress'
      break
    case 'Move to To Do':
    case 'Reopen':
      t.status = 'To Do'
      break
    case 'Mark done':
      t.status = 'Done'
      break
    case 'Submit for review':
      requireThat(note.trim(), 'Include a brief summary of your work.')
      requireThat(!link || safeUrl(link), 'Use a valid HTTPS link without embedded credentials.')
      t.submissions = [
        ...t.submissions,
        { by: me.id, at, note: note.trim(), link, decision: '', reviewer: '', reason: '', reviewedAt: 0 },
      ]
      t.status = 'In Review'
      break
    default: {
      const last = t.submissions.at(-1)
      requireThat(last && !last.decision, 'This submission is no longer pending.')
      const pass = action === 'Approve'
      requireThat(pass || note.trim(), 'Explain what needs to change.')
      t.submissions = [
        ...t.submissions.slice(0, -1),
        {
          ...last,
          reviewer: me.id,
          reviewedAt: at,
          reason: note.trim(),
          decision: pass ? 'Approved' : action === 'Request changes' ? 'Changes requested' : 'Reopened',
        },
      ]
      t.status = pass ? 'Done' : 'In Progress'
      break
    }
  }
  return t
}

export function prepareChanges(ws: Workspace, me: Person, drafts: Task[]): Task[] {
  requireThat(drafts.length > 0 && drafts.length <= limits.rows, 'Save between 1 and 200 tasks at a time.')
  const project = ws.projects.find((p) => p.id === drafts[0].projectId)
  requireThat(project && !project.archived, 'Open an active project before editing.')
  const actor = ws.people.find((p) => p.id === me.id)
  requireThat(actor && actor.role === me.role, 'Your workspace role changed. Reopen this workspace.')
  const manager = manages(actor, project)
  requireThat(manager || project.people.includes(me.id), 'You no longer have access to this project.')
  const original = new Map(ws.tasks.map((t) => [t.id, t]))
  const next = new Map(ws.tasks.filter((t) => t.projectId === project.id).map((t) => [t.id, t]))
  const ids = new Set<string>()
  const changes = drafts.map((t) => {
    const prev = original.get(t.id)
    requireThat(
      t.projectId === project.id && (!prev || prev.projectId === project.id) && !ids.has(t.id),
      'Invalid project or duplicate record.',
    )
    ids.add(t.id)
    requireThat(
      (prev?.version ?? 0) === t.version,
      'Someone changed this task. Reopen it to see the latest version.',
    )
    requireThat(prev || manager, 'Only managers can add tasks.')
    requireThat(
      t.name.trim() && t.name.length <= 160 && t.description.length <= limits.description,
      'Enter a title up to 160 characters and a description up to 3,000.',
    )
    requireThat(
      !t.assignee || (project.people.includes(t.assignee) && ws.people.some((p) => p.id === t.assignee)),
      'Select a current project member.',
    )
    requireThat(!t.start || !t.due || t.start <= t.due, 'The due date precedes the start date.')
    requireThat(t.comments.length <= limits.comments, 'This task has reached 100 comments.')
    requireThat(
      t.duration > 0 && Number.isInteger(t.duration) && t.hours >= 0,
      'Check duration and estimated hours.',
    )
    requireThat(
      /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,31}$/.test(t.code),
      'Choose a task ID up to 32 characters, starting with a letter or number.',
    )
    if (!prev)
      requireThat(
        t.status === 'To Do' && !t.submissions.length && !t.comments.length,
        'New work must start in To Do.',
      )
    if (prev) {
      requireThat(prev.code === t.code && prev.createdAt === t.createdAt, 'Task identity cannot be changed.')
      if (prev.status === 'In Review')
        requireThat(t.assignee === prev.assignee, 'Finish the current review before reassigning this task.')
      const last = t.comments.at(-1)
      if (JSON.stringify(prev.comments) !== JSON.stringify(t.comments)) {
        requireThat(
          last &&
            last.by === me.id &&
            last.text.trim() &&
            last.text.length <= 3000 &&
            JSON.stringify(t.comments) === JSON.stringify([...prev.comments, last]),
          'Comments cannot be rewritten.',
        )
      }
      if (prev.status === t.status)
        requireThat(
          JSON.stringify(prev.submissions) === JSON.stringify(t.submissions),
          'Submission history cannot be rewritten.',
        )
    }
    if (prev?.review) requireThat(t.review, 'Review is already required for this task.')
    if (prev && prev.status !== t.status) {
      const last = t.submissions.at(-1)
      const action = actions(prev, me, manager).find((a) => {
        try {
          const expected = transition(
            prev,
            a,
            me,
            manager,
            ws.tasks,
            last?.decision ? last.reason : last?.note,
            last?.link,
          )
          if (expected.status !== t.status) return false
          const submission = expected.submissions.at(-1)
          if (submission && last) {
            if (a === 'Submit for review') submission.at = last.at
            if (prev.status === 'In Review') submission.reviewedAt = last.reviewedAt
          }
          return JSON.stringify(expected.submissions) === JSON.stringify(t.submissions)
        } catch {
          return false
        }
      })
      requireThat(action, 'Invalid transition. Open the task to check access and prerequisites.')
    }
    if (prev && !manager) {
      const allowed =
        prev.assignee === me.id ? ['status', 'submissions', 'comments', 'blocker', 'checklist'] : ['comments']
      requireThat(
        (Object.keys(prev) as (keyof Task)[]).every(
          (k) => allowed.includes(k) || JSON.stringify(prev[k]) === JSON.stringify(t[k]),
        ),
        'Only the assignee can update progress.',
      )
    }
    const updated = { ...t, name: t.name.trim(), updatedAt: Date.now(), updatedBy: me.id }
    next.set(t.id, updated)
    return updated
  })
  requireThat(next.size <= limits.tasks, 'This project would exceed 500 tasks.')
  const active = Array.from(next.values()).filter((t) => !t.archived)
  requireThat(
    new Set(Array.from(next.values(), (t) => t.code.toLowerCase())).size === next.size,
    'Task ID already exists. Choose a different ID.',
  )
  for (const t of active)
    requireThat(
      [...t.depends, ...(t.parent ? [t.parent] : [])].every(
        (id) => next.has(id) && !next.get(id)?.archived && id !== t.id,
      ),
      'Check dependencies and parents. Another active task may still need this one.',
    )
  const cycle = cyclePath(
    active.map((t) => ({ ...t, depends: [...t.depends, ...(t.parent ? [t.parent] : [])] })),
  )
  requireThat(!cycle.length, 'Circular dependency: ' + cycle.map((id) => next.get(id)?.code).join(' → '))
  return changes
}
export function applyLocal(ws: Workspace, changes: Task[]): Workspace {
  const map = new Map(ws.tasks.map((t) => [t.id, t]))
  for (const t of changes) map.set(t.id, { ...t, version: t.version + 1 })
  return { ...ws, tasks: Array.from(map.values()) }
}
