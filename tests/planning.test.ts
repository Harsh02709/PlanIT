// PlanIT by Harsh Khatri (@Harsh02709)
import { describe, expect, it } from 'vitest'
import { newTask, type Person, type Project, type Task } from '../src/model'
import { addDates, cyclePath, localDate, recommend, schedule, workweek } from '../src/planning/schedule'
import { fromTemplate, templates } from '../src/planning/templates'

import { burndown, buildPair, releaseState, sprintList, type Build } from '../src/planning/records'
import { groupSprints, progress, summarize } from '../src/planning/metrics'

const person: Person = {
  id: 'a',
  name: 'Robin',
  hours: 6,
  role: 'Member',
  skills: 'Frontend',
  title: 'Developer',
  color: '',
}
const project: Project = {
  id: 'p',
  name: 'Sample',
  description: '',
  goal: '',
  start: '2025-03-03',
  due: '2025-03-14',
  color: '',
  people: ['a', 'b', 'c', 'd', 'e'],
  leaders: [],
  archived: false,
  days: [1, 2, 3, 4, 5],
  zone: 'America/New_York',
  review: false,
}
function task(id: string, changes: Partial<Task> = {}): Task {
  return {
    ...newTask(project, person, id),
    id,
    name: id,
    assignee: person.id,
    start: project.start,
    ...changes,
  }
}
const plan = (tasks: Task[]) => schedule(tasks, project, [person])

describe('project calendar', () => {
  it('treats durations as inclusive and skips weekends, including DST', () => {
    expect(plan([task('a')]).finish).toBe('2025-03-03')
    const { byId } = plan([task('b', { depends: ['a'] }), task('a', { start: '2025-03-07' })])
    expect(byId.a.finish).toBe('2025-03-07')
    expect(byId.b.start).toBe('2025-03-10')
    expect(localDate('America/New_York', Date.parse('2025-03-09T02:00Z'))).toBe('2025-03-08')
    expect(localDate('Asia/Kolkata', Date.parse('2025-03-09T02:00Z'))).toBe('2025-03-09')
    expect(addDates('2024-02-28', 1)).toBe('2024-02-29')
  })
  it('rounds up to the next allowed working day', () => {
    const week = workweek([0, 2, 4])
    expect(week.date(week.index('2025-03-07'))).toBe('2025-03-09')
    expect(week.date(week.index('2025-03-09') + 1)).toBe('2025-03-11')
    expect(() => workweek([])).toThrow()
    expect(() => week.index('2025-02-29')).toThrow()
  })
})

describe('planning', () => {
  it('checks the seven sample tasks in reverse order with two parallel paths', () => {
    const sample = [
      task('T01', { duration: 2, hours: 12 }),
      task('T02', { assignee: 'b', duration: 2, hours: 12 }),
      task('T03', { assignee: 'c', duration: 3, hours: 18, depends: ['T01'] }),
      task('T04', { assignee: 'b', duration: 3, hours: 18, depends: ['T02'] }),
      task('T05', { assignee: 'c', duration: 2, hours: 12, depends: ['T03', 'T04'] }),
      task('T06', { assignee: 'd', duration: 2, hours: 12, depends: ['T05'] }),
      task('T07', { assignee: 'e', depends: ['T06'] }),
    ].reverse()
    const result = schedule(
      sample,
      project,
      project.people.map((id) => ({ ...person, id })),
    )
    expect(result.criticalDays).toBe(10)
    expect(result.criticalPath).toEqual(['T01', 'T03', 'T05', 'T06', 'T07'])
    expect(result.finish).toBe(project.due)
    expect(result.byId.T05.start).toBe('2025-03-10')
    expect(Object.values(result.byId).every((p) => p.critical)).toBe(true)
    expect(result.warnings).toEqual([])
  })
  it('finds float independently of shared capacity', () => {
    const { byId, finish, criticalDays } = plan([
      task('A', { duration: 2, hours: 12 }),
      task('B'),
      task('C', { depends: ['A', 'B'] }),
    ])
    expect(criticalDays).toBe(3)
    expect(byId.B.slack).toBe(1)
    expect(byId.B.delay).toBe(2)
    expect(finish).toBe('2025-03-06')
  })
  it('respects fractional availability, requested starts and deadlines without changing input', () => {
    const tasks = [task('a', { hours: 3 }), task('b', { hours: 3 })]
    expect(plan(tasks).finish).toBe(project.start)
    const locked = task('c', { start: '2025-03-12', due: '2025-03-12', hours: 7.5 })
    const result = schedule([locked], project, [{ ...person, hours: 2.5 }])
    expect(result.finish).toBe('2025-03-14')
    expect(result.warnings.join(' ')).toContain('misses due date')
    expect(locked.due).toBe('2025-03-12')
  })
  it('keeps unknown dates for hard blockers and unavailable people, including downstream work', () => {
    const result = plan([task('a', { blocker: 'No access' }), task('b', { depends: ['a'] })])
    expect(result.finish).toBe('')
    expect(result.byId.b.finish).toBe('')
    expect(schedule([task('a')], project, [{ ...person, hours: 0 }]).finish).toBe('')
    expect(plan([task('a', { assignee: 'missing' })]).finish).toBe('')
  })
  it('does not reserve completed work or move the clock backwards', () => {
    const tasks = [
      task('a', { status: 'Done', updatedAt: Date.parse('2025-03-04T18:00:00Z') }),
      task('b', { depends: ['a'] }),
    ]
    const result = schedule(tasks, project, [person], { asOf: '2025-03-11' })
    expect(result.byId.a.finish).toBe('2025-03-04')
    expect(result.byId.b.finish).toBe('2025-03-11')
  })
  it('rejects cycles, missing dependencies, foreign projects and invalid durations', () => {
    const loop = [task('a', { depends: ['b'] }), task('b', { depends: ['a'] })]
    expect(cyclePath(loop)).toEqual(['a', 'b', 'a'])
    expect(() => plan(loop)).toThrow(/cycle/)
    expect(() => plan(loop.slice(0, 1))).toThrow()
    expect(() => plan([task('a', { projectId: 'q' })])).toThrow()
    expect(() => plan([task('a', { duration: -1 })])).toThrow()
    expect(() => plan([task('a', { due: '2025-03-77' })])).toThrow()
  })
  it('suggests people by skill, queued hours and stable ID, skipping unavailable workers', () => {
    const candidate = task('pick', { category: 'Frontend' })
    const other = { ...person, id: 'b' }
    expect(recommend(candidate, [], [other, person])?.person.id).toBe('a')
    expect(recommend(candidate, [task('busy')], [other, person])?.person.id).toBe('b')
    expect(recommend(candidate, [task('busy')], [{ ...other, skills: 'Design' }, person])?.person.id).toBe(
      'a',
    )
    expect(recommend(candidate, [], [{ ...person, hours: 0 }])).toBeUndefined()
  })
  it('builds eight independent, editable schedules with fresh IDs', () => {
    expect(templates).toHaveLength(8)
    for (const name of templates) {
      const items = fromTemplate(name, project, person)
      expect(items.length).toBeGreaterThan(4)
      expect(plan(items).criticalDays).toBeGreaterThan(0)
      expect(items.every((t) => t.start && t.due && !t.assignee && !t.submissions.length)).toBe(true)
      expect(items[0].id).not.toBe(fromTemplate(name, project, person)[0].id)
    }
  })
})

describe('reporting', () => {
  const result: Build = { name: 'Web', link: 'https://example.org/web', at: 4, status: 'Passed' }
  const builds = [result, { ...result, name: 'API', link: 'https://example.org/api' }]
  const done = task('d', { updatedAt: 3, status: 'Done' })
  it('requires two distinct current builds, completed work and a checked release list', () => {
    expect(releaseState([done], builds)).toBe('Ready')
    expect(releaseState([done], [result, result])).toBe('Unknown')
    expect(releaseState([done], [result])).toBe('Unknown')
    expect(releaseState([done], [result, { ...builds[1], status: 'Failed' }])).toBe('Blocked')
    expect(releaseState([{ ...done, checklist: [{ text: 'Publish', done: false }] }], builds)).toBe('Blocked')
    expect(releaseState([{ ...done, updatedAt: 7 }], builds)).toBe('Unknown')
    expect(releaseState([done, task('b')], builds)).toBe('Blocked')
    expect(releaseState([], builds)).toBe('Unknown')
  })
  it('treats malformed records as unavailable', () => {
    expect(buildPair([null, { ...result, link: 'javascript:alert(1)' }]).map((b) => b.status)).toEqual([
      'Unknown',
      'Unknown',
    ])
    expect(
      sprintList([
        {},
        null,
        1,
        { name: 'foo', goal: '', notes: '', retrospective: '', start: '2025-03-01', due: '2025-02-29' },
      ]),
    ).toEqual([])
  })
  it('ignores archives, avoids dividing by zero and counts pending capacity only once', () => {
    const records = [
      task('gone', { archived: true, sprint: 'Past' }),
      task('a', { hours: 35, due: '2025-02-01', blocker: 'Waiting', sprint: 'Next' }),
      done,
    ]
    expect(progress([]).percent).toBe(0)
    expect(progress(records).percent).toBe(50)
    const report = summarize(records, [person], project.start, 1)
    expect(report.remaining).toBe(0)
    expect(report.blocked).toEqual(report.late)
    expect(report.capacity[0].queued).toBe(35)
    expect(groupSprints(records).size).toBe(2)
  })
  it('reduces outstanding points only on recorded approvals', () => {
    const approved = {
      ...done,
      id: 'a',
      points: 5,
      submissions: [
        {
          by: 'a',
          at: 1,
          note: '',
          link: '',
          decision: 'Approved' as const,
          reviewer: 'b',
          reason: '',
          reviewedAt: Date.parse('2025-03-04T18:00:00Z'),
        },
      ],
    }
    expect(burndown([approved, { ...done, points: 3 }], project.zone)).toEqual([
      { date: '2025-03-04', left: 3 },
    ])
  })
})
