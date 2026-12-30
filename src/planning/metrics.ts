// PlanIT by Harsh Khatri (@Harsh02709)
import { waiting, type Person, type Task } from '../model'

export function progress(tasks: Task[]) {
  const active = tasks.filter((t) => !t.archived)
  const done = active.filter((t) => t.status === 'Done')
  return {
    count: active.length,
    done: done.length,
    points: active.reduce((p, t) => p + t.points, 0),
    completedPoints: done.reduce((p, t) => p + t.points, 0),
    percent: active.length ? Math.round((100 * done.length) / active.length) : 0,
  }
}

export function groupSprints(tasks: Task[]) {
  const groups = new Map<string, Task[]>([['', []]])
  for (const t of tasks) {
    if (t.archived) continue
    if (!groups.has(t.sprint)) groups.set(t.sprint, [])
    groups.get(t.sprint)!.push(t)
  }
  return groups
}

export function summarize(tasks: Task[], people: Person[], today: string, now: number) {
  const active = tasks.filter((t) => !t.archived)
  const open = active.filter((t) => t.status !== 'Done')
  const blocked = open.filter((t) => t.blocker || waiting(t, active).length)
  const late = open.filter((t) => t.due && t.due < today)
  const due = open.filter((t) => t.due === today)
  const reviews = open.filter((t) => t.status === 'In Review')
  const bugs = open.filter((t) => t.type === 'Bug' && t.priority === 'Critical')
  const pending = reviews.flatMap((t) => {
    const last = t.submissions.at(-1)
    return last && !last.decision && last.at <= now ? [now - last.at] : []
  })
  const approved = active.flatMap((t) => {
    const last = t.submissions.at(-1)
    return t.status === 'Done' && last?.decision === 'Approved' && last.reviewedAt >= t.createdAt
      ? [last.reviewedAt - t.createdAt]
      : []
  })
  const avg = (times: number[]) => (times.length ? times.reduce((sum, t) => sum + t, 0) / times.length : null)
  const capacity = people.map((person) => {
    const assigned = open.filter((t) => t.assignee === person.id && t.status !== 'In Review')
    const queued = assigned.reduce((sum, t) => sum + t.hours, 0)
    return { person, queued, assigned, hours: person.hours * 5 }
  })
  const remaining = capacity.reduce((sum, p) => sum + Math.max(p.hours - p.queued, 0), 0)
  return {
    open,
    late,
    blocked,
    due,
    reviews,
    bugs,
    capacity,
    remaining,
    reviewWait: avg(pending),
    leadTime: avg(approved),
    approved: approved.length,
  }
}
