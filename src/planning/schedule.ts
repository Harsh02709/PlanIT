// PlanIT by Harsh Khatri (@Harsh02709)
import { priorities, type Person, type Project, type Task } from '../model'

type Node = Pick<Task, 'id' | 'depends'>
const day = 86_400_000
const iso = (date: Date) => date.toISOString().slice(0, 10)
function ordinal(value: string): number {
  const d = new Date(value + 'T00:00:00Z')
  if (!Number.isFinite(+d) || iso(d) !== value) throw new Error('Invalid date. Choose a calendar day.')
  return +d / day
}
const zoneDates = new Map<string, Intl.DateTimeFormat>()
export function localDate(zone: string, at = Date.now()): string {
  if (!zoneDates.has(zone)) zoneDates.set(zone, new Intl.DateTimeFormat('sv-SE', { timeZone: zone || 'UTC' }))
  return zoneDates.get(zone)!.format(at)
}
export function addDates(value: string, days: number) {
  return iso(new Date((ordinal(value) + days) * day))
}
export function daySpan(first: string, last: string) {
  return ordinal(last) - ordinal(first)
}

// Index only working days. Calendar arithmetic never crosses a local UTC offset.
export function workweek(days: number[]) {
  const offsets = [...new Set(days)].sort((a, b) => a - b)
  if (!offsets.length || offsets.some((n) => !Number.isInteger(n) || n < 0 || n > 6)) {
    throw new Error('Choose at least one valid working day.')
  }
  const index = (date: string) => {
    const absolute = ordinal(date) + 4 // Sunday of the week containing 1970-01-01
    const week = Math.floor(absolute / 7)
    const weekday = absolute - week * 7
    return week * offsets.length + offsets.filter((n) => n < weekday).length
  }
  const date = (n: number) => {
    const week = Math.floor(n / offsets.length)
    const offset = offsets[n - week * offsets.length]
    const when = new Date((week * 7 + offset - 4) * day)
    if (!Number.isFinite(+when) || when.getUTCFullYear() > 9999)
      throw new Error('The forecast exceeds the supported calendar.')
    return iso(when)
  }
  return { index, date }
}

function traverse<T extends Node>(nodes: T[]) {
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const seen = new Set<string>()
  const stack = new Map<string, number>()
  const ordered: T[] = []
  let cycle: string[] = []
  function visit(node: T) {
    if (seen.has(node.id) || cycle.length) return
    if (stack.has(node.id)) {
      cycle = [...Array.from(stack.keys()).slice(stack.get(node.id)), node.id]
      return
    }
    stack.set(node.id, stack.size)
    for (const id of node.depends) {
      const prev = byId.get(id)
      if (prev) visit(prev)
    }
    stack.delete(node.id)
    seen.add(node.id)
    ordered.push(node)
  }
  nodes.forEach(visit)
  return { ordered, cycle }
}

export function cyclePath(tasks: Node[]) {
  return traverse(tasks).cycle
}

export interface TaskPlan {
  start: string
  finish: string
  earliest: string
  slack: number
  critical: boolean
  issues: string[]
  delay: number
}
export interface Forecast {
  criticalDays: number
  criticalPath: string[]
  finish: string
  warnings: string[]
  byId: Record<string, TaskPlan>
  ordered: Task[]
}

export function schedule(
  tasks: Task[],
  project: Project,
  people: Person[],
  options: { asOf?: string } = {},
): Forecast {
  const calendar = workweek(project.days)
  if (project.due) ordinal(project.due)
  const base = Math.max(calendar.index(project.start), calendar.index(options.asOf || project.start))
  const active = tasks.filter((t) => !t.archived)
  const all = new Map(active.map((t) => [t.id, t]))
  if (all.size !== active.length) throw new Error('Duplicate task identifiers.')
  const team = new Map(people.filter((p) => project.people.includes(p.id)).map((p) => [p.id, p]))
  const { ordered, cycle } = traverse(
    active.sort(
      (a, b) =>
        priorities.indexOf(b.priority) - priorities.indexOf(a.priority) ||
        (a.due || '9999').localeCompare(b.due || '9999') ||
        a.code.localeCompare(b.code) ||
        a.id.localeCompare(b.id),
    ),
  )
  if (cycle.length)
    throw new Error('Dependency cycle: ' + cycle.map((id) => all.get(id)?.code || id).join(' → '))
  const ends = new Map<string, number>()
  const latest = new Map<string, number>()
  const parent = new Map<string, string>()
  let criticalDays = 0
  let last = ''
  for (const t of ordered) {
    if (t.start) ordinal(t.start)
    if (t.due) ordinal(t.due)
    if (t.projectId !== project.id || t.depends.some((id) => !all.has(id))) {
      throw new Error(t.code + ' needs a valid dependency in this project.')
    }
    if (
      !Number.isInteger(t.duration) ||
      t.duration < 1 ||
      t.duration > 3650 ||
      !Number.isFinite(t.hours) ||
      t.hours < 0 ||
      t.hours > 87600
    ) {
      throw new Error(t.code + ' has invalid duration or effort.')
    }
    let longest = 0
    for (const id of t.depends) {
      const cost = ends.get(id)!
      if (cost > longest) {
        longest = cost
        parent.set(t.id, id)
      }
    }
    const end = longest + t.duration
    ends.set(t.id, end)
    if (end > criticalDays) {
      criticalDays = end
      last = t.id
    }
  }
  const criticalPath: string[] = []
  while (last) {
    criticalPath.unshift(last)
    last = parent.get(last) || ''
  }
  for (const t of [...ordered].reverse()) {
    const end = latest.get(t.id) ?? criticalDays
    latest.set(t.id, end)
    for (const dep of t.depends) latest.set(dep, Math.min(end - t.duration, latest.get(dep) ?? criticalDays))
  }

  const byId: Record<string, TaskPlan> = Object.create(null)
  const load = new Map<string, Map<number, number>>()
  const warnings: string[] = []
  let finish = ''
  let uncertain = false
  for (const t of ordered) {
    const slack = latest.get(t.id)! - ends.get(t.id)!
    const issues: string[] = []
    const item: TaskPlan = {
      start: '',
      finish: '',
      earliest: '',
      slack,
      critical: slack === 0,
      issues,
      delay: 0,
    }
    byId[t.id] = item
    const person = team.get(t.assignee)
    if (t.status === 'Done') {
      item.finish = localDate(project.zone, t.submissions.at(-1)?.reviewedAt || t.updatedAt)
      item.start = t.start && t.start < item.finish ? t.start : item.finish
      item.earliest = item.start
    } else {
      const earliest = Math.max(
        base,
        t.start ? calendar.index(t.start) : base,
        ...t.depends.map((id) => {
          const prev = byId[id].finish
          return prev ? calendar.index(addDates(prev, 1)) : base
        }),
      )
      item.earliest = calendar.date(earliest)
      if (t.blocker) issues.push('Blocked: ' + t.blocker)
      if (t.depends.some((id) => !byId[id].finish)) issues.push('Waiting for a task without a finish date')
      if (t.assignee && !person) issues.push('Assignee is outside this project')
      if (person && !(person.hours > 0 && person.hours <= 24))
        issues.push('No daily capacity for ' + person.name)
      if (!issues.length) {
        if (!person) issues.push('Unassigned. Forecast assumes full availability')
        if (t.status === 'In Review') {
          item.start = item.finish = item.earliest
          issues.push('Forecast assumes approval on ' + item.finish)
        } else if (person && t.hours) {
          const occupied = load.get(person.id) || new Map<number, number>()
          load.set(person.id, occupied)
          let remaining = t.hours
          let cursor = earliest
          const daily = t.hours / t.duration
          while (remaining > 1e-7 && cursor - earliest < 36600) {
            const used = occupied.get(cursor) ?? 0
            const hours = Math.min(remaining, daily, person.hours - used)
            if (hours > 1e-7) {
              if (!item.start) item.start = calendar.date(cursor)
              occupied.set(cursor, used + hours)
              remaining -= hours
            }
            cursor++
          }
          if (remaining > 1e-7) throw new Error(t.code + ' exceeds the planning horizon. Check availability.')
          item.finish = calendar.date(cursor - 1)
          item.delay = cursor - earliest - t.duration
          if (item.delay > 0)
            issues.push(
              person.name +
                ' needs ' +
                item.delay +
                ' more working day' +
                (item.delay === 1 ? '' : 's') +
                ' at available capacity',
            )
        } else {
          item.start = item.earliest
          item.finish = calendar.date(earliest + t.duration - 1)
        }
      }
      if (item.finish && t.due && item.finish > t.due) issues.push('Forecast misses due date ' + t.due)
    }
    if (!item.finish) uncertain = true
    if (item.finish > finish) finish = item.finish
    issues.forEach((issue) => warnings.push(t.code + ' · ' + issue))
  }
  if (finish && project.due && finish > project.due)
    warnings.push('Forecast exceeds the project target of ' + project.due)
  return { criticalDays, criticalPath, finish: uncertain ? '' : finish, warnings, byId, ordered }
}

export function recommend(task: Task, tasks: Task[], people: Person[], days = 5) {
  const keywords = task.category
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 1)
  return people
    .filter((p) => p.hours > 0 && p.hours <= 24)
    .map((person) => {
      const skills = (person.skills + ' ' + person.title).toLowerCase()
      const match = keywords.some((word) => skills.includes(word))
      const assigned = tasks
        .filter(
          (t) =>
            !t.archived &&
            t.id !== task.id &&
            t.assignee === person.id &&
            t.status !== 'Done' &&
            t.status !== 'In Review',
        )
        .reduce((sum, t) => sum + t.hours, 0)
      const remaining = person.hours * days - assigned
      const balance =
        Math.round(Math.abs(remaining) * 10) / 10 + (remaining < 0 ? 'h over capacity' : 'h free')
      const reason = (match ? 'Skill match · ' : '') + balance + ' after queued work over ' + days + ' days'
      return { person, match, remaining, reason }
    })
    .sort(
      (a, b) =>
        Number(b.match) - Number(a.match) ||
        b.remaining - a.remaining ||
        a.person.id.localeCompare(b.person.id),
    )[0]
}
