import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { seed } from '../src/demo'
import { type Task, waiting } from '../src/model'
import { applyLocal, prepareChanges } from '../src/workflow'
import { columns, matchRows, parseCSV, parseLines, readCSVFile, toCSV, unsafeCell } from '../src/imports/csv'
import { prepareImport } from '../src/imports/prepare'
import { aliases, buildPrompt, initialBrief } from '../src/imports/prompt'

const sample = readFileSync('public/Plan-IT-Sample.csv', 'utf8')
const blank = readFileSync('public/Plan-IT-Blank.csv', 'utf8')
const start = '2026-02-02' // Monday
const settings = { hours: 8, start, due: '' }
const source = seed()
const people = source.people.map((p) => ({ ...p, hours: 8 }))
const project = { ...source.projects[0], id: 'sample', start, due: '2026-02-28' }
const workspace = { ...source, projects: [project], tasks: [] as Task[], people }
const target = { workspace, me: people[0], project, canManage: true }
const rows = matchRows(parseCSV(sample), people)
const batch = (n: number) =>
  blank +
  Array.from(
    { length: n },
    (_, i) => `T${i + 1},Task ${i + 1},,Priya,High,1,${i ? 'T' + i : ''},Design`,
  ).join('\n')

describe('CSV contract', () => {
  it('bundles the exact header and supports BOM, CRLF, embedded quotes, line breaks and commas', () => {
    expect(blank.trim()).toBe(columns.join(','))
    const text = '\uFEFF' + blank + 'T1,"Map, ""build""","two\nlines",,Low,1,,QA'
    expect(parseCSV(text.replaceAll('\n', '\r\n') + '\r\n\r\n')[0]).toMatchObject({
      task_name: 'Map, "build"',
      description: 'two\r\nlines',
    })
    expect(parseCSV(text)).toHaveLength(1)
  })
  it('rejects corrupted or unsupported files before a preview', async () => {
    expect(() => parseCSV(sample.replace('priority', 'rank'))).toThrow(/headers/)
    expect(() => parseCSV(blank + 'T1,short')).toThrow(/eight columns/)
    expect(() => parseCSV(blank + 'T1,"title')).toThrow(/row 2/)
    expect(() => parseCSV(sample + '\0')).toThrow(/binary/)
    expect(() => parseCSV(batch(201))).toThrow(/200/)
    expect(() => parseCSV('é'.repeat(500001))).toThrow(/1 MB/)
    await expect(readCSVFile(new File([sample], 'plan.xlsx'))).rejects.toThrow(/csv/)
    await expect(readCSVFile(new File([new Uint8Array([255, 0, 225])], 'plan.csv'))).rejects.toThrow(/UTF-8/)
  })
  it('blocks incoming formulas and protects every exported text field', () => {
    const plan = prepareImport([{ ...rows[0], description: ' =1+1' }], target, settings)
    expect(plan.errorCount).toBeGreaterThan(0)
    const unsafe = {
      ...plan.tasks[0],
      name: '\t=1',
      description: '+1',
      category: ' @SUM(1)',
      code: '-1',
      assignee: 'bad',
    }
    const exported = toCSV([unsafe], [{ ...target.me, name: '＝1', id: 'bad' }])
    expect(Object.values(parseCSV(exported)[0]).some(unsafeCell)).toBe(false)
  })
})

describe('Import preview and atomic submission', () => {
  it('resolves all seven records and six edges in two passes and preserves round trips', () => {
    const plan = prepareImport([...rows].reverse(), target, settings)
    expect(plan.errorCount).toBe(0)
    expect(plan.warningCount).toBe(0)
    expect(plan.tasks).toHaveLength(7)
    expect(plan.tasks.flatMap((t) => t.depends)).toHaveLength(6)
    const lookup = (code: string) => plan.tasks.find((t) => t.code === code)!
    expect(waiting(lookup('T05'), plan.tasks)).toEqual([lookup('T03').id, lookup('T04').id])
    expect(
      plan.tasks
        .filter((t) => !t.depends.length)
        .map((t) => t.code)
        .sort(),
    ).toEqual(['T01', 'T02'])
    expect(plan.criticalDays).toBe(10)
    expect(plan.finish).toBe('2026-02-13')
    expect(new Set(plan.tasks.map((t) => t.assignee)).size).toBe(5)
    const restored = prepareImport(matchRows(parseCSV(toCSV(plan.tasks, people)), people), target, settings)
    expect(restored.tasks.map((t) => [t.id, t.assignee, ...t.depends])).toEqual(
      plan.tasks.map((t) => [t.id, t.assignee, ...t.depends]),
    )
  })
  it.each([
    { task_id: 'T02' },
    { task_id: '' },
    { task_name: '' },
    { duration_days: '1.5' },
    { duration_days: '0' },
    { duration_days: '2e1' },
    { priority: 'Top' },
    { depends_on: 'T01' },
    { depends_on: 'T999' },
    { depends_on: 'T07' },
    { description: 'a'.repeat(3001) },
  ])('blocks invalid changes in row %#', (patch) => {
    const plan = prepareImport([{ ...rows[0], ...patch }, ...rows.slice(1)], target, settings)
    expect(plan.errorCount).toBeGreaterThan(0)
  })
  it('requires explicit choices for unknown and ambiguous names, including membership changes', () => {
    const [ambiguous] = matchRows([rows[0]], [...people, { ...people[0], name: 'Priya K.' }])
    const [unknown] = matchRows([{ ...rows[0], assigned_to: 'Person99' }], people)
    expect(ambiguous.issue).toContain('Ambiguous')
    expect(unknown.issue).toContain('Unknown')
    expect(prepareImport([unknown], target, settings).errorCount).toBeGreaterThan(0)
    expect(
      prepareImport([rows[0]], { ...target, project: { ...project, people: [] } }, settings).errorCount,
    ).toBeGreaterThan(0)
    expect(prepareImport(rows, { ...target, canManage: false }, settings).errorCount).toBeGreaterThan(0)
  })
  it('skips blank lines, flags duplicate pasted titles and detects repeated CSV IDs', () => {
    const { tasks } = prepareImport(rows, target, settings)
    const drafts = parseLines('\n- Design wireframes\n\nMore detail\n More detail\n', tasks)
    expect(drafts).toHaveLength(3)
    const saved = { ...target, workspace: { ...workspace, tasks } }
    expect(
      prepareImport(drafts, saved, settings).items.every((i) => i.notes.some((n) => n.includes('Repeated'))),
    ).toBe(true)
    expect(prepareImport(rows, saved, settings).errorCount).toBeGreaterThan(0)
  })
  it('prepares 200 tasks in one change set, refuses a replay, and checks the exact capacity boundary', () => {
    const drafts = matchRows(parseCSV(batch(200)), people)
    const { tasks, errorCount } = prepareImport(drafts, target, settings)
    expect(errorCount).toBe(0)
    const changes = prepareChanges(workspace, target.me, tasks)
    expect(workspace.tasks).toHaveLength(0)
    const retry = prepareImport(drafts, target, settings).tasks
    expect(retry.map((t) => t.id)).toEqual(tasks.map((t) => t.id))
    const saved = applyLocal(workspace, changes)
    expect(saved.tasks).toHaveLength(200)
    expect(() => prepareChanges(saved, target.me, retry)).toThrow()
    const tasksAt = (n: number) =>
      Array.from({ length: n }, (_, i) => ({ ...tasks[0], id: 'a' + i, code: 'A' + i, archived: true }))
    const withTasks = (n: number) => ({ ...target, workspace: { ...workspace, tasks: tasksAt(n) } })
    expect(prepareImport(drafts, withTasks(300), settings).errorCount).toBe(0)
    expect(prepareImport(drafts, withTasks(301), settings).errorCount).toBeGreaterThan(0)
  })
})

describe('Planning instructions', () => {
  const brief = { ...initialBrief(project, people), goal: 'Ship a site', scope: 'Home and contact' }
  it('uses aliases by default, maps returned aliases and supports explicit names', () => {
    const text = buildPrompt(brief, people)
    expect(text).toContain(columns.join(','))
    expect(text).toContain('Member01')
    expect(text).not.toContain(people[0].name)
    expect(buildPrompt({ ...brief, useNames: true }, people)).toContain(people[0].name)
    expect(matchRows([{ ...rows[0], assigned_to: 'Member01' }], people, aliases(brief))[0].assignee).toBe(
      people[0].id,
    )
  })
  it('blocks sensitive fields before rendering instructions', () => {
    for (const scope of ['user@example.test', '#/invite/abc', 'https://example.test', 'api_key=abc']) {
      expect(() => buildPrompt({ ...brief, scope }, people)).toThrow(/credentials/)
    }
  })
})
