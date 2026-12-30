// PlanIT by Harsh Khatri (@Harsh02709)
import { limits, newTask, priorities, type Context, type Priority } from '../model'
import { cyclePath, schedule } from '../planning/schedule'
import { columns, type Draft, key, unsafeCell } from './csv'

export interface Options {
  hours: number
  start: string
  due: string
}
type Target = Pick<Context, 'workspace' | 'project' | 'me' | 'canManage'>

function tally(values: string[]) {
  const counts = new Map<string, number>()
  for (const value of values) counts.set(key(value), (counts.get(key(value)) || 0) + 1)
  return counts
}

// The final separator cannot appear in a valid code. Codes have project scope,
// so retries and reordered rows always address the same records.
const taskId = (projectId: string, code: string) => projectId + '~' + code.toUpperCase()

export function prepareImport(rows: Draft[], target: Target, options: Options) {
  const { project, me, workspace } = target
  const people = workspace.people.filter((p) => project.people.includes(p.id))
  const existing = workspace.tasks.filter((t) => t.projectId === project.id)
  const slots = Math.max(0, limits.tasks - existing.length)
  const errors: string[] = []
  const warnings: string[] = []
  if (!target.canManage || project.archived) errors.push('You need permission to manage an active project.')
  if (rows.length > limits.rows || !rows.length) errors.push(`Choose 1 to ${limits.rows} rows.`)
  if (rows.length > slots)
    errors.push(`Only ${slots} of ${limits.tasks} task slots remain. Choose another project or remove rows.`)
  if (!(options.hours > 0 && options.hours <= 24))
    errors.push('Set working hours per day above 0 and up to 24.')
  if (!options.start) errors.push('Choose a start date.')
  if (options.due && options.due < options.start) errors.push('The deadline precedes the start.')
  const taken = new Set(existing.map((t) => key(t.code)))
  const counts = tally(rows.map((row) => row.task_id))
  const titles = tally([...rows.map((row) => row.task_name), ...existing.map((t) => t.name)])
  const items = rows.map((row) => {
    const code = row.task_id.trim()
    const issues: string[] = []
    const notes: string[] = []
    const name = row.task_name.trim()
    const duration = Number(row.duration_days)
    if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,31}$/.test(code))
      issues.push(
        'Use an ID of 1–32 letters, digits, dots, underscores or hyphens, starting with a letter or digit.',
      )
    if (counts.get(key(code))! > 1) issues.push('Duplicate ID in this import.')
    if (taken.has(key(code)))
      issues.push('This ID already exists. Check for a previous import, including archived tasks.')
    if (!name || name.length > 160) issues.push('Use a title of 1–160 characters.')
    if (name && titles.get(key(name))! > 1) notes.push('Repeated task title. Check for duplicates.')
    if (row.description.length > limits.description)
      issues.push(`Shorten the description to ${limits.description} characters.`)
    if (row.category.length > 120) issues.push('Shorten the category to 120 characters.')
    if (columns.some((c) => unsafeCell(row[c]))) issues.push('Remove spreadsheet formula prefixes.')
    if (!priorities.includes(row.priority as Priority)) issues.push('Choose a listed priority.')
    if (!/^\d+$/.test(row.duration_days) || duration < 1 || duration > 3650)
      issues.push('Use 1–3650 whole working days.')
    if (row.issue) issues.push(row.issue)
    if (row.assignee && !people.some((p) => p.id === row.assignee))
      issues.push('This person left the project. Choose another assignee.')
    const inputs = row.depends_on.trim() ? row.depends_on.split(',').map((d) => d.trim()) : []
    if (inputs.length > limits.rows) issues.push('Too many dependencies.')
    const refs = inputs.slice(0, limits.rows)
    if (new Set(refs.map(key)).size !== refs.length) issues.push('Remove repeated dependencies.')
    if (refs.some((d) => key(code) === key(d))) issues.push('A task cannot depend on itself.')
    const missing = refs.find((d) => !d || !counts.has(key(d)))
    if (missing !== undefined)
      issues.push(`Missing dependency “${missing.slice(0, 32)}”. Reference an ID in this file.`)
    const task = {
      ...newTask(project, me, code),
      id: taskId(project.id, code),
      name,
      description: row.description,
      assignee: row.assignee,
      category: row.category.trim(),
      priority: row.priority as Priority,
      duration,
      hours: +(duration * options.hours).toFixed(2),
      start: options.start,
      due: options.due,
      depends: refs.map((d) => taskId(project.id, d)),
    }
    return { row, issues, notes, task }
  })
  const tasks = items.map((item) => item.task)
  let finish = ''
  let criticalDays = 0
  if (!items.some((i) => i.issues.length) && !errors.length) {
    const cycle = cyclePath(tasks)
    if (cycle.length) {
      const path = cycle.map((id) => tasks.find((t) => t.id === id)!.code)
      errors.push('Dependency cycle · ' + path.join(' → '))
      items
        .filter((i) => cycle.includes(i.task.id))
        .forEach((i) => i.issues.push('Part of a dependency cycle.'))
    } else {
      try {
        const forecast = schedule([...existing, ...tasks], project, people)
        criticalDays = schedule(tasks, project, people).criticalDays
        for (const { task, notes, issues } of items) {
          const proposed = forecast.byId[task.id]
          notes.push(...proposed.issues)
          task.start = proposed.start || task.start
          task.due = options.due || proposed.finish
          if (task.due && task.due < task.start)
            issues.push('The chosen deadline precedes the projected start.')
          if (proposed.finish > finish) finish = proposed.finish
        }
        if (items.some((i) => !forecast.byId[i.task.id].finish)) {
          finish = ''
          warnings.push('Some tasks have no forecast. Resolve availability issues or leave dates open.')
        }
        if (project.due && finish > project.due)
          warnings.push(`Projected finish exceeds the project target of ${project.due}.`)
      } catch (err) {
        errors.push(
          err instanceof Error ? err.message : 'Could not calculate dates. Check the project calendar.',
        )
      }
    }
  }
  const errorCount = errors.length + items.reduce((n, item) => n + item.issues.length, 0)
  const warningCount = warnings.length + items.reduce((n, item) => n + item.notes.length, 0)
  return { items, tasks, errors, warnings, errorCount, warningCount, finish, criticalDays, slots }
}
