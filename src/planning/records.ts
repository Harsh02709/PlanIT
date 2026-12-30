// PlanIT by Harsh Khatri (@Harsh02709)
import { safeUrl, type Project, type Task } from '../model'
import { localDate } from './schedule'

export type Build = NonNullable<Project['builds']>[number]
export type Sprint = NonNullable<Project['sprints']>[number]

export const recordFields = {
  name: 100,
  goal: 240,
  notes: 1200,
  retrospective: 1200,
  link: 1200,
}
function bounded(value: unknown, max: number): value is string {
  return typeof value === 'string' && value.length <= max
}
function calendarDay(value: unknown): value is string {
  if (!bounded(value, 10) || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(value + 'T00:00Z')
  return Number.isFinite(+date) && date.toISOString().slice(0, 10) === value
}

export function sprintList(source: unknown): Sprint[] {
  if (!Array.isArray(source) || source.length > 50) return []
  const result: Sprint[] = []
  for (const item of source) {
    if (!item || typeof item !== 'object') continue
    const { name, goal, start, due, notes, retrospective } = item
    if (
      bounded(name, recordFields.name) &&
      name.trim() &&
      !result.some((s) => s.name === name) &&
      bounded(goal, recordFields.goal) &&
      calendarDay(start) &&
      calendarDay(due) &&
      due >= start &&
      bounded(notes, recordFields.notes) &&
      bounded(retrospective, recordFields.retrospective)
    )
      result.push({ name, goal, start, due, notes, retrospective })
  }
  return result
}

export function blankBuild(i: number): Build {
  return { name: 'Build ' + (i + 1), status: 'Unknown', link: '', at: 0 }
}

// The build engine's wire format is unknown. Only interpret explicit, manually recorded results.
export function buildPair(source: unknown): Build[] {
  return [0, 1].map((i) => {
    if (!Array.isArray(source) || source.length !== 2) return blankBuild(i)
    const item = source[i]
    if (!item || typeof item !== 'object') return blankBuild(i)
    const { name, status, link, at } = item
    if (
      !bounded(name, recordFields.name) ||
      !name.trim() ||
      !bounded(link, recordFields.link) ||
      (link && !safeUrl(link)) ||
      !['Passed', 'Failed', 'Unknown'].includes(status) ||
      !Number.isSafeInteger(at) ||
      at < 0 ||
      at > 8.64e15 ||
      (status !== 'Unknown' && !(at && link))
    )
      return blankBuild(i)
    return { name, status, link, at }
  })
}

export function releaseState(tasks: Task[], builds: Build[]) {
  const active = tasks.filter((t) => !t.archived)
  const pair = buildPair(builds)
  const current = Math.max(0, ...active.map((t) => t.updatedAt))
  const outdated = pair.some((b) => b.at < current)
  const duplicates =
    pair[0].name.trim().toLowerCase() === pair[1].name.trim().toLowerCase() || pair[0].link === pair[1].link
  if (
    active.some(
      (t) =>
        t.status !== 'Done' ||
        t.blocker ||
        t.checklist.some((c) => !c.done) ||
        (t.review && t.submissions.at(-1)?.decision !== 'Approved'),
    ) ||
    pair.some((b) => b.status === 'Failed')
  )
    return 'Blocked'
  if (!active.length || duplicates || outdated || pair.some((b) => b.status === 'Unknown')) return 'Unknown'
  return 'Ready'
}

// Reconstruct approved-point changes from recorded decisions for the current scope only.
export function burndown(tasks: Task[], zone: string) {
  let left = 0
  const changes = new Map<string, number>()
  for (const t of tasks) {
    if (t.archived || !t.points) continue
    left += t.points
    const decision = t.submissions.at(-1)
    if (t.status === 'Done' && decision?.decision === 'Approved' && decision.reviewedAt > 0) {
      const date = localDate(zone, decision.reviewedAt)
      changes.set(date, (changes.get(date) || 0) + t.points)
    }
  }
  return Array.from(changes.keys())
    .sort()
    .map((date) => {
      left -= changes.get(date)!
      return { date, left }
    })
}
